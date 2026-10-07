import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import Dashboard from "../../client/src/pages/Dashboard";
import { dashboardOverview } from "../../shared/dashboard";

const state = vi.hoisted(() => ({ today: "2026-10-07", overview: {} as any, salary: {} as any, household: {} as any }));
vi.mock("../../client/src/contexts/TenantContext", () => ({ useTenant: () => ({ tenantSlug: "demo", tenantPath: (path: string) => `/t/demo${path}` }) }));
vi.mock("@tanstack/react-query", async importOriginal => ({
  ...await importOriginal<typeof import("@tanstack/react-query")>(),
  useQuery: (options: any) => options.queryKey[0] === "dashboard-overview" ? state.overview : state.household,
}));
vi.mock("../../client/src/hooks/useSalaryPayment", () => ({ useSalaryMonthSummary: () => state.salary }));
vi.mock("../../shared/household-expenses", async importOriginal => ({
  ...await importOriginal<typeof import("../../shared/household-expenses")>(), indiaToday: () => state.today,
}));
const render = () => renderToStaticMarkup(<Router ssrPath="/t/demo/"><Dashboard /></Router>);
beforeEach(() => {
  state.today = "2026-10-07";
  const query = (data: unknown) => ({ data, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() });
  state.overview = query(dashboardOverview(state.today, [{ id: "staff", name: "Example employee", jobRole: "Cook", active: true }], [], [], [{ employeeId: "staff", currentBalance: 20.20 }]));
  state.salary = query({ salaryDueTotal: "1234.56", salaryPaidTotal: "1200.10", employeeCount: 1 });
  state.household = query({ householdTotal: "100.15", salaryTotal: "20.20", otherExpensesTotal: "0.00", totalExpenditure: "120.35", loansTotal: "200.40", advancesTotal: "30.50", salaryBasis: "Salary Paid from Salaries; assumed equal to due unless adjusted.", warnings: [] });
});
describe("Useful dashboard content", () => {
  it("shows accurate amounts, periods, work roles and working period-specific links", () => {
    const html = render();
    expect(html).toContain("September 2026");
    expect(html).toContain("October 2026");
    for (const value of ["₹1,234.56", "₹1,200.10", "₹120.35", "₹20.20", "Cook"]) expect(html).toContain(value);
    expect(html).toContain('href="/t/demo/salary-structure?month=9&amp;year=2026"');
    expect(html).toContain('href="/t/demo/loans?employeeId=staff"');
    expect(html).toContain("not confirmation of payment");
    expect(html).toContain("Not included in expenditure");
    expect(html).not.toContain("Total Deductions");
  });
  it("does not hide healthy sections or show stale salary totals after a salary error", () => {
    state.salary.isError = true;
    const html = render();
    expect(html).toContain("Salary summary isn’t available");
    expect(html).toContain("Try again");
    expect(html).not.toContain("₹1,234.56");
    expect(html).toContain("₹120.35");
    expect(html).toContain("Example employee");
  });
  it("retains the page title and navigation during loading without claiming no leave", () => {
    state.overview.isLoading = true;
    const html = render();
    expect(html).toContain('data-testid="text-page-title"');
    expect(html).toContain("Loading section");
    expect(html).not.toContain("No approved leave for today");
    expect(html).toContain('href="/t/demo/employees/new"');
  });
  it("links January's previous salary period to December of the previous year", () => {
    state.today = "2027-01-04";
    expect(render()).toContain('href="/t/demo/salary-structure?month=12&amp;year=2026"');
  });
});
