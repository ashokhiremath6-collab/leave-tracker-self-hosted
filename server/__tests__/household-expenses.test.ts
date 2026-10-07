import { describe, expect, it } from "vitest";
import {
  categoryBreakdown, expenseInputSchema, expenditureReport, fromPaisa, indiaToday,
  legacyDate, monthPeriod, toPaisa, validateExpenseCategories,
  type HouseholdCategory, type HouseholdExpense, type PaymentRecord,
} from "../../shared/household-expenses";

const categories: HouseholdCategory[] = [
  { id: "root", name: "Groceries", parentId: null, level: 1, archived: false },
  { id: "sub", name: "Fresh food", parentId: "root", level: 2, archived: false },
  { id: "leaf", name: "Vegetables", parentId: "sub", level: 3, archived: false },
];
const entry = (id: string, amount: string, date = "2026-09-15", extra = {}): HouseholdExpense => ({
  ...expenseInputSchema.parse({ expenseDate: date, amount, description: "Items", categoryId: "root" }),
  id, createdAt: `${date}T00:00:00Z`, ...extra,
});
const payment = (id: string, type: string, amount: number, salaryPaid?: number | null, date = "15/09/2026"): PaymentRecord => ({
  id, employeeId: "staff", employeeName: "Staff member", type, amount, salaryPaid, date,
});

describe("Exact household amounts and category hierarchy", () => {
  it("adds decimal amounts without floating point drift", () => {
    expect(fromPaisa(toPaisa("0.10") + toPaisa("0.20"))).toBe("0.30");
    expect(fromPaisa(toPaisa("999999999999.99"))).toBe("999999999999.99");
  });
  it.each(["-1", "NaN", "Infinity", "1e3", "12.345", ""])("rejects invalid amount %s", amount => {
    expect(expenseInputSchema.safeParse({ expenseDate: "2026-09-15", amount, description: "Item", categoryId: "root" }).success).toBe(false);
  });
  it("requires description, date and category and validates optional quantity", () => {
    expect(expenseInputSchema.safeParse({ expenseDate: "2026-02-30", amount: "10", description: "", categoryId: "" }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ expenseDate: "2026-09-15", amount: "10", description: "Items", categoryId: "root", quantity: "-1" }).success).toBe(false);
  });
  it("rolls up each hierarchy level, including entries assigned directly at each level", () => {
    const breakdown = categoryBreakdown(categories, [
      entry("a", "100.00"),
      entry("b", "25.50", undefined, { subcategoryId: "sub" }),
      entry("c", "10.25", undefined, { subcategoryId: "sub", subsubcategoryId: "leaf" }),
    ]);
    expect(breakdown[0].total).toBe("135.75");
    expect(breakdown[0].directTotal).toBe("100.00");
    expect(breakdown[0].children[0].total).toBe("35.75");
    expect(breakdown[0].children[0].children[0].total).toBe("10.25");
  });
  it("preserves archived categories for historical entries but rejects new assignments", () => {
    const archived = categories.map(category => ({ ...category, archived: category.id === "root" }));
    const values = entry("past", "25", undefined, { subcategoryId: "sub", subsubcategoryId: "leaf" });
    expect(() => validateExpenseCategories(values, archived)).toThrow("Archived");
    expect(() => validateExpenseCategories(values, archived, values)).not.toThrow();
    expect(categoryBreakdown(archived, [values])[0].children[0].children[0].archived).toBe(true);
    expect(categoryBreakdown(archived, [values])[0].total).toBe("25.00");
  });
  it("rejects missing parents and IDs from another organisation", () => {
    expect(() => validateExpenseCategories(entry("a", "1", undefined, { subsubcategoryId: "leaf" }), categories)).toThrow("hierarchy");
    expect(() => validateExpenseCategories(entry("a", "1", undefined, { categoryId: "other-tenant" }), categories)).toThrow("hierarchy");
  });
});

describe("India dates, month-to-date and history", () => {
  it("uses the India month-end boundary instead of UTC midnight", () => {
    expect(indiaToday(new Date("2026-09-30T18:29:59Z"))).toBe("2026-09-30");
    expect(indiaToday(new Date("2026-09-30T18:30:00Z"))).toBe("2026-10-01");
  });
  it("cuts the current month off at today and uses complete historical months", () => {
    expect(monthPeriod(10, 2026, "2026-10-07").end).toBe("2026-10-07");
    expect(monthPeriod(9, 2026, "2026-10-07").end).toBe("2026-09-30");
    expect(monthPeriod(2, 2024, "2026-10-07").end).toBe("2024-02-29");
    expect(monthPeriod(2, 2025, "2026-10-07").end).toBe("2025-02-28");
  });
  it("selects boundaries consistently for household entries and salary payment dates", () => {
    const report = expenditureReport(monthPeriod(1, 2026, "2026-10-07"), categories,
      [entry("a", "10", "2025-12-31"), entry("b", "20", "2026-01-01"), entry("c", "30", "2026-01-31"), entry("d", "40", "2026-02-01")],
      [payment("p1", "salary_payment", -5, 100, "31/01/2026"), payment("p2", "salary_payment", -5, 200, "01/02/2026")]);
    expect(report.householdTotal).toBe("50.00");
    expect(report.salaryTotal).toBe("100.00");
    expect(report.entries.map(item => item.id)).toEqual(["c", "b"]);
    expect(legacyDate("31/02/2026")).toBeNull();
  });
  it("excludes future-dated items from the current month-to-date view", () => {
    const report = expenditureReport(monthPeriod(10, 2026, "2026-10-07"), categories,
      [entry("today", "1", "2026-10-07"), entry("later", "2", "2026-10-08")],
      [payment("future", "salary_payment", 0, 100, "08/10/2026")]);
    expect(report.totalExpenditure).toBe("1.00");
  });
  it("includes salary-only and empty months in history", () => {
    const period = monthPeriod(9, 2026, "2026-10-07");
    expect(expenditureReport(period, categories, [], [payment("s", "salary_payment", -500, 20000)]).totalExpenditure).toBe("20000.00");
    expect(expenditureReport(period, categories, [], []).totalExpenditure).toBe("0.00");
  });
});

describe("Recorded cash expenditure and avoiding double counting", () => {
  it("reconciles household plus actual salary paid, separating loans and advances", () => {
    const report = expenditureReport(monthPeriod(9, 2026, "2026-10-07"), categories,
      [entry("a", "1250.50"), entry("b", "349.50")], [
        payment("salary", "salary_payment", -1000, 20000),
        payment("loan", "loan", 5000),
        payment("advance", "advance", 2000),
        payment("recover", "monthly_deduction", -1000),
        payment("manual", "manual_deduction", -500),
        payment("opening", "opening_balance", 9000),
      ]);
    expect(report.householdTotal).toBe("1600.00");
    expect(report.salaryTotal).toBe("20000.00");
    expect(report.totalExpenditure).toBe("21600.00");
    expect(report.loansTotal).toBe("5000.00");
    expect(report.advancesTotal).toBe("2000.00");
    expect(report.disbursements).toHaveLength(2);
    expect(report.salaryRecords).toHaveLength(1);
  });
  it("does not substitute a loan deduction for an absent salaryPaid field", () => {
    const report = expenditureReport(monthPeriod(9, 2026, "2026-10-07"), categories, [],
      [payment("missing", "salary_payment", -1000, null)]);
    expect(report.salaryTotal).toBe("0.00");
    expect(report.warnings[0]).toContain("no valid Salary Paid");
  });
  it("rounds legacy REAL payroll amounts to paisa once per payment", () => {
    const report = expenditureReport(monthPeriod(9, 2026, "2026-10-07"), categories, [],
      [payment("a", "salary_payment", 0, 0.1), payment("b", "salary_payment", 0, 0.2)]);
    expect(report.salaryTotal).toBe("0.30");
  });
});
