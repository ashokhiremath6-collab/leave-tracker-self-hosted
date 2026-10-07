import { describe, expect, it } from "vitest";
import { monthPeriod } from "../../shared/household-expenses";
import { salaryPaymentInputSchema, salaryPaymentsForPeriod, salaryMonthSummary, previousSalaryMonth, type SalaryInputs } from "../../shared/salary-payments";

const period = monthPeriod(9, 2026, "2026-10-07");
const inputs = (): SalaryInputs => ({
  staff: [{ id: "staff", name: "Staff", active: true, joinDate: "01/01/2026", grossMonthlySalary: 20000 }],
  structures: [], customs: [], revisions: [], overtime: [], legacyPayments: [], savedPayments: [],
});
const summary = (data: SalaryInputs, selected = period) => salaryPaymentsForPeriod(selected, data, "2026-10-07").summaries[0];

describe("Salary page paid-equals-due policy", () => {
  it("defaults to the last calendar month, including across a January year boundary", () => {
    expect(previousSalaryMonth("2026-10-07")).toEqual({ month: 9, year: 2026 });
    expect(previousSalaryMonth("2026-01-01")).toEqual({ month: 12, year: 2025 });
  });
  it("aggregates each employee once with exact money and employee-wise detail", () => {
    const first = { ...summary(inputs()), employeeName: "Zed", monthlySalary: "100.10", overtime: "0.20", salaryDue: "100.30", salaryPaid: "99.99" };
    const second = { ...first, employeeId: "staff2", employeeName: "Amy", monthlySalary: "200.20", overtime: "0.30", salaryDue: "200.50", salaryPaid: "200.01" };
    const report = salaryMonthSummary(period, [first, second], ["Fixture warning"]);
    expect(report).toMatchObject({ employeeCount: 2, monthlySalaryTotal: "300.30", overtimeTotal: "0.50", salaryDueTotal: "300.80", salaryPaidTotal: "300.00", warnings: ["Fixture warning"] });
    expect(report.employees.map(item => item.employeeName)).toEqual(["Amy", "Zed"]);
    expect(report.employees[0]).toEqual(second);
  });
  it("returns explicit empty employee breakdown with zero totals for a successful empty period", () => {
    expect(salaryMonthSummary(period, [])).toMatchObject({ employeeCount: 0, monthlySalaryTotal: "0.00", overtimeTotal: "0.00", salaryDueTotal: "0.00", salaryPaidTotal: "0.00", employees: [] });
  });
  it("automatically assumes due equals paid without a new payment entry", () => {
    const result = summary(inputs());
    expect(result.salaryDue).toBe("20000.00");
    expect(result.salaryPaid).toBe("20000.00");
    expect(result.source).toBe("assumed");
    expect(result.id).toBeNull();
  });
  it("includes all salary components and only that month's overtime exactly once", () => {
    const data = inputs();
    data.structures = [{ employeeId: "staff", basicSalary: 10000, railwayPass: 100, dogWalkingFees: 200, carWashingFees: 300, otherActivityFees: 400, medicalInsurance: 500, uniforms: 600, childrenExpenditure: 700 }];
    data.customs = [{ employeeId: "staff", monthlyAmount: 0.10 }, { employeeId: "staff", monthlyAmount: 0.20 }];
    data.overtime = [{ employeeId: "staff", date: "30/09/2026", amount: 1000 }, { employeeId: "staff", date: "01/10/2026", amount: 2000 }];
    expect(summary(data).monthlySalary).toBe("12800.30");
    expect(summary(data).salaryDue).toBe("13800.30");
    expect(summary(data).salaryPaid).toBe("13800.30");
  });
  it("preserves and sums existing salary-paid records rather than adding the default again", () => {
    const data = inputs();
    data.legacyPayments = [
      { id: "p1", employeeId: "staff", employeeName: "Staff", date: "02/09/2026", type: "salary_payment", amount: -500, salaryPaid: 9000 },
      { id: "p2", employeeId: "staff", employeeName: "Staff", date: "30/09/2026", type: "salary_payment", amount: -1000, salaryPaid: 10000 },
      { id: "loan", employeeId: "staff", employeeName: "Staff", date: "30/09/2026", type: "loan", amount: 5000 },
    ];
    expect(summary(data).salaryPaid).toBe("19000.00");
    expect(summary(data).source).toBe("legacy");
  });
  it("a saved Salary-page amount replaces both legacy payments and the default", () => {
    const data = inputs();
    data.legacyPayments = [{ id: "legacy", employeeId: "staff", employeeName: "Staff", date: "30/09/2026", type: "salary_payment", amount: -1000, salaryPaid: 18000 }];
    data.savedPayments = [{ id: "saved", employeeId: "staff", month: 9, year: 2026, salaryPaid: "17000.15", paymentDate: "2026-09-30", notes: "Adjusted actual pay" }];
    const result = summary(data);
    expect(result.salaryPaid).toBe("17000.15");
    expect(result.salaryDue).toBe("20000.00");
    expect(result.source).toBe("saved");
    expect(result.id).toBe("saved");
  });
  it("allows a saved zero payment and preserves an existing zero payment", () => {
    const data = inputs();
    data.legacyPayments = [{ id: "legacy", employeeId: "staff", employeeName: "Staff", date: "30/09/2026", type: "salary_payment", amount: -1000, salaryPaid: 0 }];
    expect(summary(data).salaryPaid).toBe("0.00");
    data.savedPayments = [{ id: "saved", employeeId: "staff", month: 9, year: 2026, salaryPaid: "0.00", paymentDate: "2026-09-30", notes: null }];
    expect(summary(data).salaryPaid).toBe("0.00");
    expect(summary(data).source).toBe("saved");
  });
  it("uses recorded salary revisions rather than today's components for past months", () => {
    const data = inputs();
    data.staff[0].grossMonthlySalary = 25000;
    data.revisions = [{ employeeId: "staff", effectiveDate: "2026-10-01", previousSalary: 20000, newSalary: 25000 }];
    expect(summary(data).salaryDue).toBe("20000.00");
    expect(summary(data, monthPeriod(10, 2026, "2026-10-07")).salaryDue).toBe("25000.00");
  });
  it("limits current-month overtime and legacy payments to the India reporting cutoff", () => {
    const data = inputs();
    data.overtime = [{ employeeId: "staff", date: "07/10/2026", amount: 500 }, { employeeId: "staff", date: "08/10/2026", amount: 1000 }];
    data.legacyPayments = [{ id: "future", employeeId: "staff", employeeName: "Staff", date: "08/10/2026", type: "salary_payment", amount: -1000, salaryPaid: 10000 }];
    const result = summary(data, monthPeriod(10, 2026, "2026-10-07"));
    expect(result.salaryPaid).toBe("20500.00");
    expect(result.source).toBe("assumed");
  });
  it("does not assume payment before joining, for inactive employees, or future periods", () => {
    const data = inputs();
    data.staff[0].joinDate = "01/10/2026";
    expect(summary(data).salaryPaid).toBe("0.00");
    data.staff[0].joinDate = "01/01/2026";
    data.staff[0].active = false;
    expect(summary(data).salaryPaid).toBe("0.00");
    data.staff[0].active = true;
    expect(summary(data, monthPeriod(11, 2026, "2026-10-07")).salaryPaid).toBe("0.00");
  });
  it("does not flag absent payments as missing when paid-equals-due is the chosen default", () => {
    expect(salaryPaymentsForPeriod(period, inputs(), "2026-10-07").warnings).toEqual([]);
  });
  it("validates exact money, payment dates, and the pay month", () => {
    const value = { month: 9, year: 2026, salaryPaid: "0.10", paymentDate: "2026-09-30" };
    expect(salaryPaymentInputSchema.safeParse(value).success).toBe(true);
    for (const salaryPaid of ["-1", "NaN", "0.001", ""]) expect(salaryPaymentInputSchema.safeParse({ ...value, salaryPaid }).success).toBe(false);
    expect(salaryPaymentInputSchema.safeParse({ ...value, month: 13 }).success).toBe(false);
    expect(salaryPaymentInputSchema.safeParse({ ...value, paymentDate: "2026-09-31" }).success).toBe(false);
  });
});
