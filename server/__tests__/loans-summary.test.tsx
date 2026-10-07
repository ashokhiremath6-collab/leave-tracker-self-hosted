import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { loansSummary } from "../../shared/loans-summary";
import { LoansSummary } from "../../client/src/components/loans/LoansSummary";

const employees = [
  { id: "a", name: "Cook fixture", jobRole: "Cook", active: true },
  { id: "b", name: "Former fixture", active: false },
  { id: "c", name: "Driver fixture", jobRole: "Driver", active: true },
  { id: "d", name: "Settled fixture", active: true },
];
const account = { id: "account", employeeId: "a", openingBalance: 500.10, openingBalanceDate: "01/10/2026", monthlyDeduction: 50.50, currentBalance: 100.10 };
const summary = loansSummary(employees, [
  account, { ...account, id: "second", employeeId: "b", currentBalance: 20.20 },
  { ...account, id: "settled", employeeId: "d", currentBalance: 0 },
]);
const props = { data: summary, isLoading: false, isError: false, isFetching: false, selectedEmployeeId: "a", onRetry: vi.fn(), onSelectEmployee: vi.fn() };

describe("Loans and advances itemised summary", () => {
  it("preserves each account, includes former staff and distinguishes missing from settled", () => {
    expect(summary.outstandingTotal).toBe("120.30");
    expect(summary.accountCount).toBe(3);
    expect(summary.rows.find(row => row.employeeId === "c")?.account).toBeNull();
    expect(summary.rows.find(row => row.employeeId === "d")?.account?.currentBalance).toBe("0.00");
    expect(summary.rows.find(row => row.employeeId === "b")?.active).toBe(false);
  });
  it("does not offset someone else's debt with credit or fabricate totals from invalid amounts", () => {
    expect(loansSummary(employees, [account, { ...account, employeeId: "b", currentBalance: -300 }]).outstandingTotal).toBe("100.10");
    expect(() => loansSummary(employees, [{ ...account, currentBalance: NaN }])).toThrow("Invalid loan account");
  });
  it("shows itemised amounts, roles, missing-account labels and accessible selection", () => {
    const html = renderToStaticMarkup(<LoansSummary {...props} />);
    for (const text of ["₹120.30", "₹500.10", "₹50.50", "₹100.10", "No account", "Inactive", "Driver", 'aria-pressed="true"', "Current balance"]) expect(html).toContain(text);
    expect(html).toContain("View loan account for Cook fixture");
  });
  it("handles loading and errors without presenting stale totals as valid", () => {
    const loading = renderToStaticMarkup(<LoansSummary {...props} data={undefined} isLoading />);
    expect(loading).toContain("Loading loan summary");
    expect(loading).not.toContain("No account");
    const error = renderToStaticMarkup(<LoansSummary {...props} isError isFetching />);
    expect(error).toContain("Could not load");
    expect(error).toContain("disabled");
    expect(error).not.toContain("₹120.30");
  });
  it("handles an empty successful summary", () => {
    expect(renderToStaticMarkup(<LoansSummary {...props} data={loansSummary([], [])} />)).toContain("No employees to show");
  });
});
