import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { revokeRemovedSuperAdminAccess } from "../organisation-access-revocation";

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

describe("Approved one-time employee copy and access removal", () => {
  it("uses the transactional copy at production startup instead of restoring access", () => {
    const auth = readFileSync("server/replitAuth.ts", "utf8");
    expect(auth).toMatch(/if \(process\.env\.NODE_ENV === "production"\) \{\s+const \{ copyDeepakToSeaFacePark \}/);
    expect(auth).toContain("await copyDeepakToSeaFacePark(householdPool)");
    expect(auth).not.toContain("restoreOrganisationAdminAccess");
  });
});
