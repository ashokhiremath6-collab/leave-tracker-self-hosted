import { Router, type Request, type Response } from "express";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { ZodError } from "zod";
import { householdDb as db } from "./household-db";
import { employees, householdCategories, householdExpenses, loanTransactions } from "@shared/schema";
import { getSalaryPayments } from "./salary-payments";
import { SALARY_PAGE_BASIS } from "@shared/salary-payments";
import {
  categoryInputSchema, categoryUpdateSchema, expenseInputSchema, expenditureReport,
  monthPeriod, indiaToday, categoryAvailable, legacyDate, validateExpenseCategories,
  fromPaisa, toPaisa,
} from "@shared/household-expenses";

export const householdRouter = Router();
const categoriesFor = (tenantId: string) => db.select().from(householdCategories)
  .where(eq(householdCategories.tenantId, tenantId)).orderBy(asc(householdCategories.name));

class InputError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const handle = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  async (req: Request, res: Response) => {
    try { await fn(req, res); }
    catch (error: any) {
      if (error instanceof ZodError) return res.status(400).json({ error: error.issues[0]?.message || "Invalid input" });
      if (error instanceof InputError) return res.status(error.status).json({ error: error.message });
      if (error.code === "23505") return res.status(409).json({ error: "A category with this name already exists under the same heading" });
      console.error("Household expenses request failed:", error);
      res.status(500).json({ error: "Unable to save or load household expenses. Please try again." });
    }
  };

householdRouter.get("/categories", handle(async (req, res) => {
  res.json(await categoriesFor(req.tenantId));
}));

householdRouter.post("/categories", handle(async (req, res) => {
  const values = categoryInputSchema.parse(req.body);
  const categories = await categoriesFor(req.tenantId);
  const parent = values.parentId ? categories.find(item => item.id === values.parentId) : undefined;
  if (values.parentId && (!parent || !categoryAvailable(parent, categories))) {
    throw new InputError("Choose an active parent category in this organisation");
  }
  const level = parent ? parent.level + 1 : 1;
  if (level > 3) throw new InputError("Categories can have at most three levels");
  const [category] = await db.insert(householdCategories).values({
    tenantId: req.tenantId, name: values.name, parentId: values.parentId || null, level,
  }).returning();
  res.status(201).json(category);
}));

householdRouter.put("/categories/:id", handle(async (req, res) => {
  const values = categoryUpdateSchema.parse(req.body);
  const [category] = await db.update(householdCategories).set(values)
    .where(and(eq(householdCategories.id, req.params.id), eq(householdCategories.tenantId, req.tenantId))).returning();
  if (!category) throw new InputError("Category not found", 404);
  res.json(category);
}));

householdRouter.post("/entries", handle(async (req, res) => {
  const values = expenseInputSchema.parse(req.body);
  try { validateExpenseCategories(values, await categoriesFor(req.tenantId)); }
  catch (error: any) { throw new InputError(error.message); }
  const [entry] = await db.insert(householdExpenses).values({ ...values, tenantId: req.tenantId }).returning();
  res.status(201).json(entry);
}));

householdRouter.put("/entries/:id", handle(async (req, res) => {
  const where = and(eq(householdExpenses.id, req.params.id), eq(householdExpenses.tenantId, req.tenantId));
  const [existing] = await db.select().from(householdExpenses).where(where);
  if (!existing) throw new InputError("Expense not found", 404);
  const values = expenseInputSchema.parse(req.body);
  try { validateExpenseCategories(values, await categoriesFor(req.tenantId), existing); }
  catch (error: any) { throw new InputError(error.message); }
  const [entry] = await db.update(householdExpenses).set({ ...values, updatedAt: new Date() }).where(where).returning();
  if (!entry) throw new InputError("Expense not found", 404);
  res.json(entry);
}));

householdRouter.delete("/entries/:id", handle(async (req, res) => {
  const [deleted] = await db.delete(householdExpenses)
    .where(and(eq(householdExpenses.id, req.params.id), eq(householdExpenses.tenantId, req.tenantId))).returning({ id: householdExpenses.id });
  if (!deleted) throw new InputError("Expense not found", 404);
  res.json({ deleted: true });
}));

householdRouter.get("/report", handle(async (req, res) => {
  const today = indiaToday();
  let period;
  try {
    period = monthPeriod(
      req.query.month === undefined ? Number(today.slice(5, 7)) : Number(req.query.month),
      req.query.year === undefined ? Number(today.slice(0, 4)) : Number(req.query.year), today,
    );
  } catch (error: any) { throw new InputError(error.message); }
  const [categories, entries, payments, salaries] = await Promise.all([
    categoriesFor(req.tenantId),
    db.select().from(householdExpenses)
      .where(and(eq(householdExpenses.tenantId, req.tenantId), gte(householdExpenses.expenseDate, period.start), lte(householdExpenses.expenseDate, period.end)))
      .orderBy(desc(householdExpenses.expenseDate), desc(householdExpenses.createdAt)),
    // Legacy dates are DD/MM/YYYY, so compare normalized calendar dates in the
    // shared report function instead of lexicographically comparing SQL strings.
    db.select({
      id: loanTransactions.id, employeeId: loanTransactions.employeeId,
      employeeName: employees.name, date: loanTransactions.date, type: loanTransactions.type,
      amount: loanTransactions.amount, salaryPaid: loanTransactions.salaryPaid,
    }).from(loanTransactions)
      .innerJoin(employees, and(eq(employees.id, loanTransactions.employeeId), eq(employees.tenantId, req.tenantId)))
      .where(eq(loanTransactions.tenantId, req.tenantId)),
    getSalaryPayments(req.tenantId, period),
  ]);
  // Salary is supplied once by the same service as the Salary page.
  // The legacy helper still supplies the separate loan/advance cash totals.
  const report = expenditureReport(period, categories, entries, payments.filter(item => item.type !== "salary_payment"));
  const salaryPaisa = salaries.records.reduce((total, item) => total + toPaisa(item.salaryPaid)!, BigInt(0));
  report.salaryTotal = fromPaisa(salaryPaisa);
  report.totalExpenditure = fromPaisa(toPaisa(report.householdTotal)! + salaryPaisa);
  report.salaryBasis = SALARY_PAGE_BASIS;
  report.salaryRecords = salaries.records.map(item => ({
    id: item.id || `${item.source}:${item.employeeId}:${period.year}-${period.month}`,
    employeeId: item.employeeId, employeeName: item.employeeName, date: item.paymentDate,
    type: "salary_payment", amount: item.salaryPaid, source: item.source,
  })).sort((a, b) => b.date.localeCompare(a.date));
  report.warnings.push(...salaries.warnings);
  res.json(report);
}));
