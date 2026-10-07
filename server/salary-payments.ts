import { Router, type Request, type Response } from "express";
import { and, asc, eq } from "drizzle-orm";
import { ZodError } from "zod";
import { householdDb as db } from "./household-db";
import { employees, loanTransactions, overtimeEntries, salaryCustomComponents, salaryPeriodPayments, salaryRevisions, salaryStructures } from "@shared/schema";
import { indiaToday, legacyDate, monthPeriod, fromPaisa, toPaisa, type Period } from "@shared/household-expenses";
import { salaryPaymentInputSchema, salaryPaymentsForPeriod, salaryMonthSummary, previousSalaryMonth } from "@shared/salary-payments";
import { isAdmin } from "./replitAuth";

export async function getSalaryPayments(tenantId: string, period: Period) {
  const [staff, structures, customs, revisions, overtime, legacyPayments, savedPayments] = await Promise.all([
    db.select().from(employees).where(eq(employees.tenantId, tenantId)),
    db.select().from(salaryStructures).where(eq(salaryStructures.tenantId, tenantId)),
    db.select().from(salaryCustomComponents).where(eq(salaryCustomComponents.tenantId, tenantId)),
    db.select().from(salaryRevisions).where(eq(salaryRevisions.tenantId, tenantId)).orderBy(asc(salaryRevisions.createdAt)),
    db.select().from(overtimeEntries).where(eq(overtimeEntries.tenantId, tenantId)),
    db.select({
      id: loanTransactions.id, employeeId: loanTransactions.employeeId, employeeName: employees.name,
      date: loanTransactions.date, type: loanTransactions.type, amount: loanTransactions.amount, salaryPaid: loanTransactions.salaryPaid,
    }).from(loanTransactions).innerJoin(employees, and(eq(employees.id, loanTransactions.employeeId), eq(employees.tenantId, tenantId)))
      .where(and(eq(loanTransactions.tenantId, tenantId), eq(loanTransactions.type, "salary_payment"))),
    db.select().from(salaryPeriodPayments).where(and(eq(salaryPeriodPayments.tenantId, tenantId), eq(salaryPeriodPayments.month, period.month), eq(salaryPeriodPayments.year, period.year))),
  ]);
  const result = salaryPaymentsForPeriod(period, { staff, structures, customs, revisions, overtime, legacyPayments, savedPayments });
  // Include defaults only for active employees present by the reporting cutoff.
  // Explicit old or saved payments are still included for inactive employees.
  const eligibleIds = new Set(staff.filter(employee => {
    const join = legacyDate(employee.joinDate);
    return employee.active && (!join || join <= period.end) && period.start <= indiaToday();
  }).map(employee => employee.id));
  return { ...result, records: result.summaries.filter(item => item.source !== "assumed" || eligibleIds.has(item.employeeId)) };
}

export const salaryPaymentRouter = Router();
const handle = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try { await fn(req, res); }
    catch (error: any) {
      if (error instanceof ZodError) return res.status(400).json({ error: error.issues[0]?.message || "Invalid payment" });
      console.error("Salary payments:", error.message);
      res.status(500).json({ error: "Could not load or save salary payment" });
    }
  };
function readPeriod(month: unknown, year: unknown) {
  const today = indiaToday();
  return monthPeriod(month === undefined ? Number(today.slice(5, 7)) : Number(month), year === undefined ? Number(today.slice(0, 4)) : Number(year), today);
}
salaryPaymentRouter.get("/summary", isAdmin, handle(async (req, res) => {
  const previous = previousSalaryMonth();
  let period: Period;
  try { period = readPeriod(req.query.month ?? previous.month, req.query.year ?? previous.year); }
  catch { return res.status(400).json({ error: "Invalid reporting month or year" }); }
  const result = await getSalaryPayments(req.tenantId, period);
  res.json(salaryMonthSummary(period, result.records, result.warnings));
}));

salaryPaymentRouter.get("/:employeeId", handle(async (req, res) => {
  const user = req.dbUser as unknown as { role: string; employeeId: string | null } | undefined;
  if (user?.role !== "admin" && user?.employeeId !== req.params.employeeId) return res.status(403).json({ error: "You can only view your own salary payment" });
  let period: Period;
  try { period = readPeriod(req.query.month, req.query.year); }
  catch { return res.status(400).json({ error: "Invalid reporting month or year" }); }
  const result = await getSalaryPayments(req.tenantId, period);
  const record = result.summaries.find(item => item.employeeId === req.params.employeeId);
  if (!record) return res.status(404).json({ error: "Employee not found" });
  res.json(record);
}));
salaryPaymentRouter.put("/:employeeId", isAdmin, handle(async (req, res) => {
  const input = salaryPaymentInputSchema.parse(req.body);
  const period = readPeriod(input.month, input.year);
  if (input.paymentDate < period.start || input.paymentDate > period.end) return res.status(400).json({ error: "Payment date must be within the selected reporting period, through today for the current month" });
  const [employee] = await db.select({ id: employees.id }).from(employees)
    .where(and(eq(employees.tenantId, req.tenantId), eq(employees.id, req.params.employeeId)));
  if (!employee) return res.status(404).json({ error: "Employee not found" });
  const salaryPaid = fromPaisa(toPaisa(input.salaryPaid)!);
  await db.insert(salaryPeriodPayments).values({
    tenantId: req.tenantId, employeeId: employee.id, month: input.month, year: input.year,
    salaryPaid, paymentDate: input.paymentDate, notes: input.notes || null,
  }).onConflictDoUpdate({
    target: [salaryPeriodPayments.tenantId, salaryPeriodPayments.employeeId, salaryPeriodPayments.year, salaryPeriodPayments.month],
    set: { salaryPaid, paymentDate: input.paymentDate, notes: input.notes || null, updatedAt: new Date() },
  });
  const result = await getSalaryPayments(req.tenantId, period);
  res.json(result.summaries.find(item => item.employeeId === employee.id));
}));
