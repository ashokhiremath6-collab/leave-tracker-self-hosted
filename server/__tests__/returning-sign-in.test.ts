import { beforeEach, describe, expect, it, vi } from "vitest";
import router from "../routes";

const storage = vi.hoisted(() => ({
  getUserByEmail: vi.fn(), getUserByEmailAcrossOrgs: vi.fn(),
  getDefaultOrganization: vi.fn(), getOrganizationById: vi.fn(),
  getOrganizationBySlug: vi.fn(), getEmployee: vi.fn(),
}));
vi.mock("../storage", () => ({ storage }));
vi.mock("../replitAuth", () => ({
  isAuthenticated: vi.fn(), isAdmin: vi.fn(), isSuperAdmin: vi.fn(),
}));
vi.mock("../imageVerification", () => ({ verifyLocation: vi.fn() }));

const member = (slug: string, active = true, role = "admin") => ({
  id: `user-${slug}`, email: "returning@example.test", name: "Returning user",
  tenantId: `org-${slug}`, active, role, employeeId: null,
  createdAt: new Date("2026-10-01"), lastLoginAt: new Date("2026-10-11"),
  organization: { id: `org-${slug}`, name: slug, slug, active: true },
});
const route = (router as any).stack.find((layer: any) => layer.route?.path === "/api/auth/user").route.stack.at(-1).handle;
function request(explicit = false, preferred?: string) {
  return {
    isAuthenticated: () => true, user: { claims: { email: "returning@example.test" } },
    tenantId: "org-default", originalUrl: explicit ? "/t/private/api/auth/user" : "/api/auth/user",
    query: preferred ? { organisation: preferred } : {},
  };
}
function response() {
  const res = { json: vi.fn(), status: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}
beforeEach(() => {
  vi.resetAllMocks();
  storage.getDefaultOrganization.mockResolvedValue({ id: "org-default" });
  storage.getOrganizationById.mockResolvedValue({ slug: "default" });
});
describe("Reopening with a remembered authenticated session", () => {
  it("restores an independent admin instead of treating her inactive default membership as logout", async () => {
    storage.getUserByEmail.mockResolvedValue(member("default", false, "employee"));
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([member("default", false, "employee"), member("seaface-park")]);
    const res = response();
    await route(request(), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ id: "user-seaface-park", organizationSlug: "seaface-park", role: "admin" }));
  });
  it("restores the selected organisation for someone with two admin memberships", async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([member("default"), member("seaface-park")]);
    const res = response();
    await route(request(false, "seaface-park"), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ organizationSlug: "seaface-park" }));
  });
  it("does not grant access to another person's remembered organisation", async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([member("own-org")]);
    const res = response();
    await route(request(false, "unrelated-org"), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ organizationSlug: "own-org", role: "admin" }));
    expect(storage.getOrganizationBySlug).not.toHaveBeenCalled();
  });
  it("keeps an owner's remembered organisation when global access is already authorised", async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([member("default", true, "super_admin")]);
    storage.getOrganizationBySlug.mockResolvedValue({ slug: "seaface-park", active: true });
    const res = response();
    await route(request(false, "seaface-park"), res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ organizationSlug: "seaface-park", role: "super_admin" }));
  });
  it("does not use a different membership to authorise an explicit inaccessible tenant", async () => {
    const res = response();
    await route(request(true), res);
    expect(res.json).toHaveBeenCalledWith(null);
    expect(storage.getUserByEmailAcrossOrgs).not.toHaveBeenCalled();
  });
  it("reports a temporary server failure rather than falsely reporting logout", async () => {
    storage.getUserByEmail.mockRejectedValue(new Error("Temporary connection failure"));
    const res = response();
    await route(request(), res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).not.toHaveBeenCalledWith(null);
  });
  it("still requires login after actual logout", async () => {
    const res = response();
    await route({ ...request(), isAuthenticated: () => false }, res);
    expect(res.json).toHaveBeenCalledWith(null);
  });
});
