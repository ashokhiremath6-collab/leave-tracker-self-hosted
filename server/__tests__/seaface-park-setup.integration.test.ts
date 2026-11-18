import { describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { configureSeaFacePark } from "../seaface-park-setup";
import { restoreOrganisationAdminAccess } from "../organisation-access-revocation";

describe.skipIf(process.env.RUN_DATABASE_TESTS !== "true")("SeaFace Park setup with PostgreSQL", () => {
  it("keeps both organisations separate, grants only local admin access and is repeat-safe", async () => {
    const { householdPool } = await import("../household-db");
    const client = await householdPool.connect();
    // Session-local temporary tables shadow real tables on this connection only.
    // No actual memberships, organisations or records are changed by this test.
    const testPool = {
      connect: async () => ({ query: client.query.bind(client), release() {} }),
    } as unknown as Pick<Pool, "connect">;
    try {
      await client.query(`
        CREATE TEMP TABLE organizations (
          id varchar PRIMARY KEY, name varchar NOT NULL, slug varchar UNIQUE, active boolean DEFAULT true
        );
        CREATE TEMP TABLE users (
          id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
          tenant_id varchar NOT NULL REFERENCES organizations(id),
          email varchar NOT NULL, name varchar NOT NULL, role varchar NOT NULL, active boolean DEFAULT true
        );
        INSERT INTO organizations (id,name,slug) VALUES
          ('default-org-id','Creator organisation','default'),
          ('independent-org','Seaface Park','seaface-park');
        INSERT INTO users (tenant_id,email,name,role,active) VALUES
          ('default-org-id','saanyamehra2@gmail.com','Example recipient','employee',false),
          ('independent-org','saanyamehra2@gmail.com','Example recipient','admin',true),
          ('default-org-id','hiremathvarun@gmail.com','Example second admin','admin',true),
          ('default-org-id','owner@example.test','Example owner','super_admin',true);
      `);
      expect(await configureSeaFacePark(testPool)).toBe(1);
      expect(await configureSeaFacePark(testPool)).toBe(0);
      const name = await client.query("SELECT name FROM organizations WHERE id = 'independent-org'");
      expect(name.rows[0].name).toBe("SeaFace Park");
      const memberships = await client.query(
        "SELECT tenant_id,email,role,active FROM users ORDER BY tenant_id,email",
      );
      expect(memberships.rows).toHaveLength(5);
      expect(memberships.rows).toEqual(expect.arrayContaining([
        { tenant_id: "independent-org", email: "saanyamehra2@gmail.com", role: "admin", active: true },
        { tenant_id: "independent-org", email: "hiremathvarun@gmail.com", role: "admin", active: true },
        { tenant_id: "default-org-id", email: "hiremathvarun@gmail.com", role: "admin", active: true },
        { tenant_id: "default-org-id", email: "saanyamehra2@gmail.com", role: "employee", active: false },
        { tenant_id: "default-org-id", email: "owner@example.test", role: "super_admin", active: true },
      ]));
      await client.query("UPDATE users SET role='employee', active=false WHERE tenant_id='default-org-id' AND email='hiremathvarun@gmail.com'");
      expect(await restoreOrganisationAdminAccess(client as any)).toBe(1);
      expect(await restoreOrganisationAdminAccess(client as any)).toBe(0);
      const varun = await client.query(
        "SELECT tenant_id,role,active FROM users WHERE email='hiremathvarun@gmail.com' ORDER BY tenant_id",
      );
      expect(varun.rows).toEqual([
        { tenant_id: "default-org-id", role: "admin", active: true },
        { tenant_id: "independent-org", role: "admin", active: true },
      ]);
      // Repeated startup keeps the independent organisation unchanged.
      expect(await configureSeaFacePark(testPool)).toBe(0);
      // A later membership deactivation must not be undone on a cold start.
      await client.query("UPDATE users SET active=false WHERE tenant_id='independent-org' AND email='hiremathvarun@gmail.com'");
      expect(await configureSeaFacePark(testPool)).toBe(0);
      const inactive = await client.query("SELECT active FROM users WHERE tenant_id='independent-org' AND email='hiremathvarun@gmail.com'");
      expect(inactive.rows[0].active).toBe(false);
    } finally {
      await client.query("ROLLBACK");
      await client.query("DROP TABLE IF EXISTS pg_temp.users; DROP TABLE IF EXISTS pg_temp.organizations");
      client.release();
      await householdPool.end();
    }
  }, 15000);
});
