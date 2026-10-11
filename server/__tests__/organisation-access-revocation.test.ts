import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { revokeRemovedSuperAdminAccess, revokeRemovedOrganisationAdminAccess } from "../organisation-access-revocation";

describe("Requested super-admin access removal", () => {
  it("deactivates only the former super-admin membership in the owner's organisation", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: "removed-membership" }] });
    expect(await revokeRemovedSuperAdminAccess({ query } as any)).toBe(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain("SET role = 'employee', active = false");
    expect(sql).toContain("tenant_id = $1");
    expect(sql).toContain("lower(email) = $2");
    expect(sql).toContain("role = 'super_admin'");
    expect(sql).not.toMatch(/DELETE|sessions/i);
    expect(params).toEqual(["default-org-id", "saanyamehra2@gmail.com"]);
  });

  it("is harmless on subsequent starts after the membership has been revoked", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    expect(await revokeRemovedSuperAdminAccess({ query } as any)).toBe(0);
  });

  it("does not report inactive memberships as signed-in users", () => {
    const routes = readFileSync("server/routes.ts", "utf8");
    const authUser = routes.slice(routes.indexOf("router.get('/api/auth/user'"), routes.indexOf("// Tenant configuration endpoint"));
    expect(authUser).toContain("if (!user || !user.active)");
  });
});

describe("Requested removal from the owner's organisation", () => {
  it("removes only Varun's default membership without deleting records or other sessions", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: "removed-membership" }] });
    expect(await revokeRemovedOrganisationAdminAccess({ query } as any)).toBe(1);
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain("SET role = 'employee', active = false");
    expect(sql).toContain("tenant_id = $1");
    expect(sql).toContain("lower(email) = $2");
    expect(sql).toContain("active = true");
    expect(sql).not.toMatch(/DELETE|sessions/i);
    expect(params).toEqual(["default-org-id", "hiremathvarun@gmail.com"]);
  });
  it("does nothing after access is already revoked", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    expect(await revokeRemovedOrganisationAdminAccess({ query } as any)).toBe(0);
  });
  it("sets up the independent membership before revoking the original access", () => {
    const auth = readFileSync("server/replitAuth.ts", "utf8");
    expect(auth.indexOf("await configureSeaFacePark")).toBeLessThan(auth.indexOf("await revokeRemovedOrganisationAdminAccess"));
  });
});
