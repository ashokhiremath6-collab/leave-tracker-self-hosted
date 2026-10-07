import { z } from "zod";
import { fromPaisa, indiaToday, legacyDate, recordedPaisa, toPaisa, validDate, type Period, type PaymentRecord } from "./household-expenses";

export const salaryPaymentInputSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(1900).max(2100),
  salaryPaid: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, "Enter a non-negative paid amount with up to two decimal places"),
  paymentDate: z.string().refine(validDate, "Enter a valid payment date"),
  notes: z.string().trim().max(1000).nullable().optional(),
});
export type SalaryPaymentInput = z.infer<typeof salaryPaymentInputSchema>;
export interface SalaryPaymentSummary {
  id: string | null;
  employeeId: string;
  employeeName: string;
  period: Period;
  monthlySalary: string;
  overtime: string;
  salaryDue: string;
  salaryPaid: string;
  paymentDate: string;
  source: "assumed" | "saved" | "legacy";
  notes: string | null;
}

export interface SalaryMonthSummary {
  period: Period;
  employeeCount: number;
  monthlySalaryTotal: string;
  overtimeTotal: string;
  salaryDueTotal: string;
  salaryPaidTotal: string;
  employees: SalaryPaymentSummary[];
  warnings: string[];
}

export function previousSalaryMonth(today = indiaToday()): { month: number; year: number } {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
}

export function salaryMonthSummary(period: Period, records: SalaryPaymentSummary[], warnings: string[] = []): SalaryMonthSummary {
  const total = (field: "monthlySalary" | "overtime" | "salaryDue" | "salaryPaid") =>
    fromPaisa(records.reduce((sum, record) => sum + toPaisa(record[field]), BigInt(0)));
  return {
    period, employeeCount: records.length, monthlySalaryTotal: total("monthlySalary"),
    overtimeTotal: total("overtime"), salaryDueTotal: total("salaryDue"), salaryPaidTotal: total("salaryPaid"),
    employees: [...records].sort((a, b) => a.employeeName.localeCompare(b.employeeName)), warnings,
  };
}
interface Staff {
  id: string; name: string; active: boolean; joinDate: string; grossMonthlySalary: number;
}
interface Structure {
  employeeId: string; basicSalary: number; railwayPass: number; dogWalkingFees: number;
  carWashingFees: number; otherActivityFees: number; medicalInsurance: number;
  uniforms: number; childrenExpenditure: number;
}
interface Revision {
  employeeId: string; effectiveDate: string; previousSalary: number; newSalary: number;
}
interface SavedPayment {
  id: string; employeeId: string; month: number; year: number; salaryPaid: string;
  paymentDate: string; notes: string | null;
}
export interface SalaryInputs {
  staff: Staff[];
  structures: Structure[];
  customs: { employeeId: string; monthlyAmount: number }[];
  revisions: Revision[];
  overtime: { employeeId: string; date: string; amount: number }[];
  legacyPayments: PaymentRecord[];
  savedPayments: SavedPayment[];
}
const zero = BigInt(0);
const salaryFields: (keyof Omit<Structure, "employeeId">)[] = [
  "basicSalary", "railwayPass", "dogWalkingFees", "carWashingFees",
  "otherActivityFees", "medicalInsurance", "uniforms", "childrenExpenditure",
];
function cents(value: number, label: string) {
  const result = recordedPaisa(value);
  if (result === null) throw new Error(`Invalid ${label}; correct the source salary record`);
  return result;
}

export const SALARY_PAGE_BASIS = "Salary Paid is displayed from the Salary page. As requested, it is assumed equal to Salary Due (monthly salary plus recorded overtime) unless an existing payment or a paid amount saved on the Salary page overrides it. It is not a second salary entry. Loan/advance recoveries are not added as expenditure.";

export function salaryPaymentsForPeriod(period: Period, inputs: SalaryInputs, today = indiaToday()) {
  const summaries: SalaryPaymentSummary[] = [];
  const warnings: string[] = [];
  for (const employee of inputs.staff) {
    const join = legacyDate(employee.joinDate);
    const eligible = employee.active && (!join || join <= period.end) && period.start <= today;
    const structure = inputs.structures.find(item => item.employeeId === employee.id);
    let base = structure
      ? salaryFields.reduce((total, field) => total + cents(structure[field], "salary component"), zero)
        + inputs.customs.filter(item => item.employeeId === employee.id).reduce((total, item) => total + cents(item.monthlyAmount, "custom salary component"), zero)
      : cents(employee.grossMonthlySalary, "monthly salary");
    // Revisions contain historical grand totals, so don't add today's
    // components again when a historical revision supplies the total.
    const revisions = inputs.revisions.filter(item => item.employeeId === employee.id)
      .map(item => ({ ...item, normalized: legacyDate(item.effectiveDate) }))
      .filter(item => item.normalized !== null)
      .sort((a, b) => a.normalized!.localeCompare(b.normalized!));
    const previous = revisions.filter(item => item.normalized! <= period.end).at(-1);
    const following = revisions.find(item => item.normalized! > period.end);
    if (previous) base = cents(previous.newSalary, "historical salary");
    else if (following) base = cents(following.previousSalary, "historical salary");
    if (join && join > period.end) base = zero;
    const overtime = inputs.overtime.filter(item => {
      const date = legacyDate(item.date);
      return item.employeeId === employee.id && date && date >= period.start && date <= period.end;
    }).reduce((total, item) => total + cents(item.amount, "overtime"), zero);
    const saved = inputs.savedPayments.find(item => item.employeeId === employee.id && item.month === period.month && item.year === period.year);
    const legacy = inputs.legacyPayments.filter(item => {
      const date = legacyDate(item.date);
      return item.employeeId === employee.id && item.type === "salary_payment" && date && date >= period.start && date <= period.end;
    });
    const validLegacy = legacy.filter(item => recordedPaisa(item.salaryPaid) !== null);
    if (legacy.some(item => item.salaryPaid != null && recordedPaisa(item.salaryPaid) === null)) {
      warnings.push(`An existing Salary Paid amount for ${employee.name} is invalid. Check the Salary page.`);
    }
    const due = base + overtime;
    let paid = eligible ? due : zero;
    let paymentDate = period.end;
    let source: SalaryPaymentSummary["source"] = "assumed";
    if (validLegacy.length) {
      paid = validLegacy.reduce((total, item) => total + recordedPaisa(item.salaryPaid)!, zero);
      paymentDate = validLegacy.map(item => legacyDate(item.date)!).sort().at(-1)!;
      source = "legacy";
    }
    if (saved) {
      const savedPaid = toPaisa(saved.salaryPaid);
      if (savedPaid === null) throw new Error("Invalid saved salary payment");
      // A future-dated payment is not cash paid as of the current cutoff.
      paid = saved.paymentDate <= period.end ? savedPaid : zero;
      paymentDate = saved.paymentDate;
      source = "saved";
    }
    summaries.push({
      id: saved?.id || null, employeeId: employee.id, employeeName: employee.name, period,
      monthlySalary: fromPaisa(base), overtime: fromPaisa(overtime), salaryDue: fromPaisa(due),
      salaryPaid: fromPaisa(paid), paymentDate, source, notes: saved?.notes || null,
    });
  }
  return { summaries, warnings };
}
