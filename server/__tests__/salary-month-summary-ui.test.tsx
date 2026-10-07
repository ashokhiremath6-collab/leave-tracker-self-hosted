import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SalaryMonthSummary } from "../../client/src/components/salary/SalaryMonthSummary";
import { monthPeriod } from "../../shared/household-expenses";
import { salaryMonthSummary, type SalaryPaymentSummary } from "../../shared/salary-payments";

const period = monthPeriod(9, 2026, "2026-10-07");
const employee: SalaryPaymentSummary = {
  id: null, employeeId: "staff", employeeName: "Example staff", period,
  monthlySalary: "1000.10", overtime: "10.20", salaryDue: "1010.30", salaryPaid: "1010.30",
  source: "assumed", paymentDate: "2026-09-30", notes: null,
};
const render = (query: unknown) => renderToStaticMarkup(<SalaryMonthSummary
  month={9} year={2026} query={query as any}
  onMonthChange={() => {}} onYearChange={() => {}} onSelectEmployee={() => {}}
/>);

describe("Salary monthly overview", () => {
  it("shows totals and employee breakdown without requiring an employee selection", () => {
    const html = render({ data: salaryMonthSummary(period, [employee]), error: null, isLoading: false });
    expect(html).toContain("September 2026");
    expect(html).toContain('id="report-month"');
    expect(html).toContain('id="report-year"');
    expect(html).toContain("Example staff");
    expect(html).toContain("₹1,000.10");
    expect(html).toContain("₹1,010.30");
    expect(html).toContain("Assumed");
    expect(html).toContain("not confirmation");
  });
  it("does not display stale salary figures when loading a period fails", () => {
    const html = render({ data: salaryMonthSummary(period, [employee]), error: new Error("Fixture failure"), isLoading: false, refetch: () => {} });
    expect(html).toContain("No totals are shown");
    expect(html).toContain("Retry");
    expect(html).not.toContain("Example staff");
    expect(html).not.toContain("₹1,010.30");
  });
  it("distinguishes loading from a successful empty report", () => {
    const loading = render({ data: undefined, error: null, isLoading: true });
    expect(loading).toContain("Loading organisation payroll");
    expect(loading).not.toContain("₹0.00");
    const empty = render({ data: salaryMonthSummary(period, []), error: null, isLoading: false });
    expect(empty).toContain("₹0.00");
    expect(empty).not.toContain("Example staff");
  });
});
