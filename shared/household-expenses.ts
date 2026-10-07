import { z } from "zod";
const ZERO = BigInt(0);
const HUNDRED = BigInt(100);

export function indiaToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (key: string) => parts.find(p => p.type === key)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function legacyDate(value: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const result = match ? `${match[3]}-${match[2]}-${match[1]}` : value;
  return validDate(result) ? result : null;
}

// Never add rupee floats: new amounts and all aggregate arithmetic use paisa.
export function toPaisa(amount: string): bigint {
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount)) throw new Error("Enter a valid non-negative INR amount with at most two decimal places");
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) * HUNDRED + BigInt(fraction.padEnd(2, "0"));
}

export function fromPaisa(paisa: bigint): string {
  const sign = paisa < ZERO ? "-" : "";
  const value = paisa < ZERO ? -paisa : paisa;
  return `${sign}${value / HUNDRED}.${(value % HUNDRED).toString().padStart(2, "0")}`;
}

export function money(value: string): string { return fromPaisa(toPaisa(value)); }

// Existing payroll uses REAL. Round each recorded payment to paisa once before
// aggregating; do not infer a salary amount from a loan deduction.
export function recordedPaisa(value: number | null | undefined): bigint | null {
  if (value == null || !Number.isFinite(value) || value < 0 || value >= 1e12) return null;
  return toPaisa(value.toFixed(2));
}

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform(value => value || null);
export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(100),
  parentId: z.string().min(1).nullable().optional(),
});
export const categoryUpdateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  archived: z.boolean().optional(),
}).refine(value => value.name !== undefined || value.archived !== undefined, "No changes supplied");

const vendorCategoryIds = z.array(z.string().min(1)).min(1, "Allocate at least one category")
  .refine(ids => new Set(ids).size === ids.length, "Choose each category only once");
export const vendorInputSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required").max(150),
  categoryIds: vendorCategoryIds,
});
export const vendorUpdateSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required").max(150).optional(),
  categoryIds: vendorCategoryIds.optional(),
  archived: z.boolean().optional(),
}).refine(value => value.name !== undefined || value.categoryIds !== undefined || value.archived !== undefined, "No changes supplied");
export interface HouseholdVendor {
  id: string; name: string; archived: boolean; categoryIds: string[];
}
export function eligibleVendors(vendors: HouseholdVendor[], categoryIds: string[]): HouseholdVendor[] {
  return vendors.filter(vendor => !vendor.archived && vendor.categoryIds.some(id => categoryIds.includes(id)));
}

function itemAmountPaisa(item: { quantity: string; rate?: string | null }): bigint | null {
  if (item.rate === undefined || item.rate === null || item.rate.trim() === "") return null;
  const quantity = item.quantity.trim();
  if (!/^\d{1,10}(\.\d{1,4})?$/.test(quantity) || Number(quantity) <= 0) throw new Error("Enter a valid positive quantity");
  const [whole, fraction = ""] = quantity.split(".");
  const scaledQuantity = BigInt(whole) * BigInt(10000) + BigInt(fraction.padEnd(4, "0"));
  return (scaledQuantity * toPaisa(item.rate.trim()) + BigInt(5000)) / BigInt(10000);
}

export function expenseItemAmount(item: { quantity: string; rate?: string | null }): string | null {
  const amount = itemAmountPaisa(item);
  return amount === null ? null : fromPaisa(amount);
}

export function expenseItemsTotal(items: readonly { quantity: string; rate?: string | null }[]): string | null {
  if (!items.length) return null;
  const amounts = items.map(itemAmountPaisa);
  if (amounts.some(amount => amount === null)) return null;
  return fromPaisa(amounts.reduce<bigint>((sum, amount) => sum + amount!, BigInt(0)));
}

export const householdExpenseItemSchema = z.object({
  name: z.string().trim().min(1, "Item name is required").max(250),
  quantity: z.string().trim().regex(/^\d{1,10}(\.\d{1,4})?$/, "Enter a valid item quantity")
    .refine(value => Number(value) > 0, "Item quantity must be positive"),
  unit: optionalText(50),
  rate: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a non-negative rate with at most two decimal places").transform(money).nullish(),
});
export type HouseholdExpenseItem = z.output<typeof householdExpenseItemSchema>;

export const expenseInputSchema = z.object({
  expenseDate: z.string().refine(validDate, "Enter a valid expense date"),
  amount: z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a non-negative amount with at most two decimal places").transform(money),
  description: z.string().trim().min(1, "Description is required").max(250),
  categoryId: z.string().min(1, "Category is required"),
  subcategoryId: z.string().min(1).nullish().transform(value => value || null),
  subsubcategoryId: z.string().min(1).nullish().transform(value => value || null),
  quantity: z.string().trim().regex(/^\d{1,10}(\.\d{1,4})?$/, "Enter a valid quantity").refine(value => Number(value) > 0, "Quantity must be positive").nullish().transform(value => value || null),
  unit: optionalText(50), vendor: optionalText(150),
  items: z.array(householdExpenseItemSchema).max(100, "An expense can contain at most 100 items").optional(),
  vendorId: z.string().min(1).nullish(),
  vendorMode: z.enum(["none", "regular", "other"]).optional(),
  paymentMethod: optionalText(80), notes: optionalText(2000),
}).superRefine((value, context) => {
  const priced = value.items?.some(item => item.rate !== undefined && item.rate !== null);
  if (priced && value.items?.some(item => item.rate === undefined || item.rate === null)) {
    context.addIssue({ code: "custom", path: ["items"], message: "Enter a rate for every item to calculate the purchase total" });
  } else if (priced && value.items!.every(item => householdExpenseItemSchema.safeParse(item).success)) {
    const total = expenseItemsTotal(value.items!);
    if (total !== null && !/^\d{1,12}\.\d{2}$/.test(total)) context.addIssue({ code: "custom", path: ["amount"], message: "Purchase total cannot exceed 999999999999.99" });
  }
  if (value.vendorMode === "other" && !value.vendor) context.addIssue({ code: "custom", path: ["vendor"], message: "Enter the new vendor's name" });
  if (value.vendorMode === "regular" && !value.vendorId) context.addIssue({ code: "custom", path: ["vendorId"], message: "Select a regular vendor" });
  if (value.vendorId && (value.vendorMode === "other" || value.vendorMode === "none")) context.addIssue({ code: "custom", path: ["vendorId"], message: "Choose either a regular vendor or Other" });
}).transform(({ vendorMode, ...values }) => {
  const total = values.items ? expenseItemsTotal(values.items) : null;
  return { ...values, amount: total ?? values.amount };
});
export type ExpenseInput = z.input<typeof expenseInputSchema>;
export type ExpenseValues = z.output<typeof expenseInputSchema>;
export interface HouseholdCategory {
  id: string; name: string; parentId: string | null; level: number; archived: boolean;
}
export interface HouseholdExpense extends ExpenseValues {
  id: string; createdAt: string | Date;
}
export interface CategoryBreakdown {
  id: string; name: string; level: number; archived: boolean; total: string;
  directTotal: string; entries: HouseholdExpense[]; children: CategoryBreakdown[];
}
export interface Period {
  month: number; year: number; start: string; end: string; isCurrentMonth: boolean; currency: "INR";
}
export function monthPeriod(month: number, year: number, today = indiaToday()): Period {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1900 || year > 2100) {
    throw new Error("Select a valid month and year (1900–2100)");
  }
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const isCurrentMonth = start.slice(0, 7) === today.slice(0, 7);
  const end = isCurrentMonth ? today : `${start.slice(0, 7)}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`;
  return { month, year, start, end, isCurrentMonth, currency: "INR" };
}

export function categoryAvailable(category: HouseholdCategory, categories: HouseholdCategory[]): boolean {
  if (category.archived) return false;
  if (!category.parentId) return true;
  const parent = categories.find(item => item.id === category.parentId);
  return !!parent && !parent.archived && (!parent.parentId || categories.some(item => item.id === parent.parentId && !item.archived));
}

export function validateExpenseCategories(values: ExpenseValues, categories: HouseholdCategory[], existing?: HouseholdExpense | ExpenseValues): void {
  const root = categories.find(item => item.id === values.categoryId);
  const sub = values.subcategoryId ? categories.find(item => item.id === values.subcategoryId) : undefined;
  const leaf = values.subsubcategoryId ? categories.find(item => item.id === values.subsubcategoryId) : undefined;
  if (!root || root.level !== 1 || root.parentId ||
      (values.subcategoryId && (!sub || sub.level !== 2 || sub.parentId !== root.id)) ||
      (values.subsubcategoryId && (!sub || !leaf || leaf.level !== 3 || leaf.parentId !== sub.id))) {
    throw new Error("Select a valid category hierarchy from this organisation");
  }
  const unchanged = existing && existing.categoryId === values.categoryId &&
    existing.subcategoryId === values.subcategoryId && existing.subsubcategoryId === values.subsubcategoryId;
  if (!unchanged && [root, sub, leaf].some(item => item && !categoryAvailable(item, categories))) {
    throw new Error("Archived categories cannot be assigned to new expenses");
  }
}

export function categoryBreakdown(categories: HouseholdCategory[], entries: HouseholdExpense[]): CategoryBreakdown[] {
  const build = (category: HouseholdCategory, parentArchived = false): CategoryBreakdown => {
    const archived = parentArchived || category.archived;
    const children = categories.filter(item => item.parentId === category.id).map(item => build(item, archived));
    const direct = entries.filter(entry => (entry.subsubcategoryId || entry.subcategoryId || entry.categoryId) === category.id);
    const directTotal = direct.reduce((sum, entry) => sum + toPaisa(entry.amount), ZERO);
    const total = children.reduce((sum, child) => sum + toPaisa(child.total), directTotal);
    return { id: category.id, name: category.name, level: category.level, archived, directTotal: fromPaisa(directTotal),
      total: fromPaisa(total), entries: direct, children };
  };
  return categories.filter(item => !item.parentId).map(item => build(item));
}

export interface PaymentRecord {
  id: string; employeeId: string; employeeName: string; date: string; type: string;
  amount: number; salaryPaid?: number | null;
}
export interface CashRecord {
  id: string; employeeId: string; employeeName: string; date: string; type: string; amount: string;
  source?: "assumed" | "saved" | "legacy";
}
export interface ExpenditureReport {
  period: Period; entries: HouseholdExpense[]; breakdown: CategoryBreakdown[];
  householdTotal: string; salaryTotal: string; otherExpensesTotal: string; totalExpenditure: string;
  salaryBasis: string; salaryRecords: CashRecord[]; loansTotal: string; advancesTotal: string;
  disbursements: CashRecord[]; warnings: string[];
}

export const SALARY_BASIS = "Salary actually paid, using the recorded Salary Paid field and payment date in Loans & Advances. This is not salary earned or due. Overtime and salary components are included only if included in the recorded payment; they are not added again.";

export function expenditureReport(period: Period, categories: HouseholdCategory[], allEntries: HouseholdExpense[], payments: PaymentRecord[]): ExpenditureReport {
  const entries = allEntries.filter(entry => entry.expenseDate >= period.start && entry.expenseDate <= period.end)
    .sort((a, b) => b.expenseDate.localeCompare(a.expenseDate) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const salaryRecords: CashRecord[] = [], disbursements: CashRecord[] = [];
  let salary = ZERO, loans = ZERO, advances = ZERO, missingSalary = 0, invalidDates = 0, invalidDisbursements = 0;
  for (const payment of payments) {
    if (!["salary_payment", "loan", "advance"].includes(payment.type)) continue;
    const date = legacyDate(payment.date);
    if (!date) { invalidDates++; continue; }
    if (date < period.start || date > period.end) continue;
    const value = recordedPaisa(payment.type === "salary_payment" ? payment.salaryPaid : payment.amount);
    if (value == null) {
      if (payment.type === "salary_payment") missingSalary++;
      else invalidDisbursements++;
      continue;
    }
    const record = { id: payment.id, employeeId: payment.employeeId, employeeName: payment.employeeName,
      date, type: payment.type, amount: fromPaisa(value) };
    if (payment.type === "salary_payment") { salary += value; salaryRecords.push(record); }
    else {
      disbursements.push(record);
      if (payment.type === "loan") loans += value;
      else advances += value;
    }
  }
  const household = entries.reduce((sum, entry) => sum + toPaisa(entry.amount), ZERO);
  const warnings: string[] = [];
  if (missingSalary) warnings.push(`${missingSalary} salary-payment record(s) in this period have no valid Salary Paid amount and are excluded. Complete them in Loans & Advances.`);
  if (invalidDates) warnings.push(`${invalidDates} salary/loan/advance record(s) have invalid dates and cannot be assigned to a period.`);
  if (invalidDisbursements) warnings.push(`${invalidDisbursements} loan/advance record(s) have invalid cash amounts and are excluded from the separate cash summary.`);
  const newest = (a: CashRecord, b: CashRecord) => b.date.localeCompare(a.date);
  return {
    period, entries, breakdown: categoryBreakdown(categories, entries),
    householdTotal: fromPaisa(household), salaryTotal: fromPaisa(salary), otherExpensesTotal: "0.00",
    totalExpenditure: fromPaisa(household + salary), salaryBasis: SALARY_BASIS,
    salaryRecords: salaryRecords.sort(newest), disbursements: disbursements.sort(newest),
    loansTotal: fromPaisa(loans), advancesTotal: fromPaisa(advances), warnings,
  };
}
