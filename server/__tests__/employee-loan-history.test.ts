import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import router from "../routes";

const storage = vi.hoisted(() => ({
  getEmployee: vi.fn(), getLoanAccount: vi.fn(), getLoanTransactions: vi.fn(),
}));
vi.mock("../storage", () => ({ storage }));
vi.mock("../replitAuth", () => ({
  isAuthenticated: vi.fn(), isAdmin: vi.fn(), isSuperAdmin: vi.fn(),
}));
vi.mock("../imageVerification", () => ({ verifyLocation: vi.fn() }));

function response() {
  const res = { json: vi.fn(), status: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}
beforeEach(() => {
  vi.resetAllMocks();
  storage.getEmployee.mockResolvedValue({ id: "own-employee", tenantId: "own-org" });
  storage.getLoanAccount.mockResolvedValue({ employeeId: "own-employee", currentBalance: 500 });
  storage.getLoanTransactions.mockResolvedValue([{ employeeId: "own-employee", amount: 500 }]);
});

describe.each([
  ["/api/loans/account/:employeeId", "getLoanAccount"],
  ["/api/loans/transactions/:employeeId", "getLoanTransactions"],
] as const)("Employee-only loan access: %s", (path, method) => {
  const route = (router as any).stack.find((layer: any) => layer.route?.path === path && layer.route.methods.get).route.stack.at(-1).handle;
  const request = (employeeId = "own-employee", role = "employee") => ({
    tenantId: "own-org", params: { employeeId },
    dbUser: { employeeId: "own-employee", role }, employee: { id: "own-employee" },
  });
  it("returns only the signed-in employee's records within the current organisation", async () => {
    const res = response();
    await route(request(), res);
    expect(storage[method]).toHaveBeenCalledWith("own-employee", "own-org");
    expect(res.json).toHaveBeenCalledWith(await storage[method].mock.results[0].value);
  });
  it("blocks another employee's ID even when the URL is manually changed", async () => {
    const res = response();
    await route(request("someone-else"), res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(storage[method]).not.toHaveBeenCalled();
  });
  it("does not grant a second employee's records through conflicting email matching", async () => {
    const res = response();
    await route({ ...request("someone-else"), employee: { id: "someone-else" } }, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(storage[method]).not.toHaveBeenCalled();
  });
  it("lets an admin select an employee but does not cross organisation boundaries", async () => {
    storage.getEmployee.mockResolvedValue(undefined);
    const res = response();
    await route(request("other-org-employee", "admin"), res);
    expect(storage.getEmployee).toHaveBeenCalledWith("other-org-employee", "own-org");
    expect(res.status).toHaveBeenCalledWith(404);
    expect(storage[method]).not.toHaveBeenCalled();
  });
  it("lets an admin view a selected employee within the organisation", async () => {
    const res = response();
    await route(request("own-employee", "admin"), res);
    expect(storage[method]).toHaveBeenCalledWith("own-employee", "own-org");
    expect(res.status).not.toHaveBeenCalled();
  });
});

it("makes named employee history the default and separates cached records by organisation", () => {
  const page = readFileSync("client/src/pages/LoansAndAdvances.tsx", "utf8");
  expect(page).toContain('useState<\'account\' | \'transactions\'>("transactions")');
  expect(page).toContain("Loan History — {activeEmployee.name}");
  expect(page).toContain('const activeEmployeeId = isAdmin ? selectedEmployeeId : (myEmployee?.id || "")');
  expect(page).toContain('queryKey: [`/api/loans/transactions/${activeEmployeeId}`, tenantSlug]');
  expect(page).toContain('queryKey: [`/api/loans/account/${activeEmployeeId}`, tenantSlug]');
  expect(page).toContain('}, [activeEmployeeId, tenantSlug])');
});
