import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";

// Explicit opt-in: fixtures are temporary development records, never production.
const enabled = process.env.RUN_DATABASE_TESTS === "true" && process.env.NODE_ENV !== "production";
describe.skipIf(!enabled)("Household expenses HTTP + development database", () => {
  let db: typeof import("../household-db").householdDb;
  let pool: typeof import("../household-db").householdPool;
  let schema: typeof import("../../shared/schema");
  let server: Server;
  let base = "";
  const tenant = `household-test-${randomUUID()}`, otherTenant = `household-test-${randomUUID()}`;
  let root: string, sub: string, leaf: string, expense: string, employeeId: string;
  const call = async (path: string, method = "GET", body?: unknown, org = tenant, role = "admin") => {
    const response = await fetch(`${base}${path}`, {
      method, headers: { "Content-Type": "application/json", "X-Test-Tenant": org, "X-Test-Role": role },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
  const values = (amount = "12.34") => ({
    expenseDate: "2026-09-30", amount, description: "Integration fixture",
    categoryId: root, subcategoryId: sub, subsubcategoryId: leaf,
  });
  beforeAll(async () => {
    const [{ householdDb: connection, householdPool }, tables, { householdRouter }, { isAdmin }] = await Promise.all([
      import("../household-db"), import("../../shared/schema"), import("../household-expenses"), import("../replitAuth"),
    ]);
    db = connection; pool = householdPool; schema = tables;
    await db.insert(schema.organizations).values([
      { id: tenant, name: "Temporary expense test", slug: tenant },
      { id: otherTenant, name: "Temporary isolation test", slug: otherTenant },
    ]);
    const [employee] = await db.insert(schema.employees).values({
      tenantId: tenant, name: "Temporary test staff", email: null, grossMonthlySalary: 20000, joinDate: "01/01/2026",
    }).returning();
    employeeId = employee.id;
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.tenantId = req.get("X-Test-Tenant") === otherTenant ? otherTenant : tenant;
      req.isAuthenticated = (() => req.get("X-Test-Role") !== "anonymous") as typeof req.isAuthenticated;
      req.dbUser = { role: req.get("X-Test-Role") } as any;
      next();
    });
    app.use(isAdmin, householdRouter);
    server = await new Promise<Server>(resolve => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 30000);
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (db) {
      for (const id of [tenant, otherTenant]) {
        await db.delete(schema.householdExpenses).where(eq(schema.householdExpenses.tenantId, id));
        // Leaf-to-root removal respects the self-referencing category FK.
        for (const level of [3, 2, 1]) {
          const rows = await db.select().from(schema.householdCategories).where(eq(schema.householdCategories.tenantId, id));
          for (const row of rows.filter(item => item.level === level)) await db.delete(schema.householdCategories).where(eq(schema.householdCategories.id, row.id));
        }
        await db.delete(schema.loanTransactions).where(eq(schema.loanTransactions.tenantId, id));
        await db.delete(schema.employees).where(eq(schema.employees.tenantId, id));
        await db.delete(schema.organizations).where(eq(schema.organizations.id, id));
      }
    }
    if (pool) await pool.end();
  }, 30000);

  it("requires admin access", async () => {
    expect((await call("/categories", "GET", undefined, tenant, "employee")).status).toBe(403);
    expect((await call("/report", "GET", undefined, tenant, "anonymous")).status).toBe(401);
  });
  it("creates and renames each of three category levels and prevents a fourth", async () => {
    let result = await call("/categories", "POST", { name: "Groceries" });
    expect(result.status).toBe(201); root = result.data.id;
    result = await call("/categories", "POST", { name: "Fresh", parentId: root });
    expect(result.status).toBe(201); sub = result.data.id;
    result = await call("/categories", "POST", { name: "Vegetables", parentId: sub });
    expect(result.status).toBe(201); leaf = result.data.id;
    for (const [id, name] of [[root, "Food"], [sub, "Produce"], [leaf, "Greens"]]) {
      expect((await call(`/categories/${id}`, "PUT", { name })).data.name).toBe(name);
    }
    expect((await call("/categories", "POST", { name: "Too deep", parentId: leaf })).status).toBe(400);
    expect((await call("/categories", "POST", { name: "food" })).status).toBe(409);
  });
  it("stores all optional expense details and updates exact totals after editing", async () => {
    const created = await call("/entries", "POST", { ...values(), quantity: "2.5", unit: "kg", vendor: "Market", paymentMethod: "UPI", notes: "Test notes" });
    expect(created.status).toBe(201); expense = created.data.id;
    expect(created.data.quantity).toBe("2.5000");
    expect(created.data.amount).toBe("12.34");
    expect((await call("/report?month=9&year=2026")).data.householdTotal).toBe("12.34");
    expect((await call(`/entries/${expense}`, "PUT", values("20.01"))).status).toBe(200);
    expect((await call("/report?month=9&year=2026")).data.householdTotal).toBe("20.01");
    expect((await call("/entries", "POST", values("-5"))).status).toBe(400);
    expect((await call("/entries", "POST", { ...values(), expenseDate: "2026-09-31" })).status).toBe(400);
  });
  it("isolates categories, entries, mutations and reports by organisation", async () => {
    expect((await call("/categories", "GET", undefined, otherTenant)).data).toEqual([]);
    expect((await call(`/categories/${root}`, "PUT", { name: "Wrong tenant" }, otherTenant)).status).toBe(404);
    expect((await call("/categories", "POST", { name: "Invalid parent", parentId: root }, otherTenant)).status).toBe(400);
    expect((await call("/entries", "POST", values(), otherTenant)).status).toBe(400);
    expect((await call(`/entries/${expense}`, "PUT", values(), otherTenant)).status).toBe(404);
    expect((await call(`/entries/${expense}`, "DELETE", undefined, otherTenant)).status).toBe(404);
    expect((await call("/report?month=9&year=2026", "GET", undefined, otherTenant)).data.totalExpenditure).toBe("0.00");
  });
  it("archives every level without losing existing entries or totals", async () => {
    for (const id of [leaf, sub, root]) {
      expect((await call(`/categories/${id}`, "PUT", { archived: true })).status).toBe(200);
      expect((await call("/entries", "POST", values())).status).toBe(400);
      expect((await call(`/entries/${expense}`, "PUT", values("21.02"))).status).toBe(200);
    }
    const report = (await call("/report?month=9&year=2026")).data;
    expect(report.householdTotal).toBe("21.02");
    expect(report.breakdown[0].children[0].children[0].name).toBe("Greens");
    expect(report.breakdown[0].children[0].children[0].archived).toBe(true);
  });
  it("includes recorded salary cash, excludes repayments, and separates loan disbursements", async () => {
    await db.insert(schema.loanTransactions).values([
      { tenantId: tenant, employeeId, date: "30/09/2026", type: "salary_payment", amount: -1000, salaryPaid: 20000, balanceAfter: 0 },
      { tenantId: tenant, employeeId, date: "30/09/2026", type: "loan", amount: 5000, balanceAfter: 5000 },
      { tenantId: tenant, employeeId, date: "30/09/2026", type: "advance", amount: 2000, balanceAfter: 7000 },
      { tenantId: tenant, employeeId, date: "30/09/2026", type: "monthly_deduction", amount: -1000, balanceAfter: 6000 },
      { tenantId: tenant, employeeId, date: "01/10/2026", type: "salary_payment", amount: -500, salaryPaid: 15000, balanceAfter: 5500 },
    ]);
    const report = (await call("/report?month=9&year=2026")).data;
    expect(report.totalExpenditure).toBe("20021.02");
    expect(report.salaryTotal).toBe("20000.00");
    expect(report.loansTotal).toBe("5000.00");
    expect(report.advancesTotal).toBe("2000.00");
    expect(report.salaryRecords[0].employeeId).toBe(employeeId);
    const history = (await call("/report?month=10&year=2026")).data;
    expect(history.householdTotal).toBe("0.00");
    expect(history.salaryTotal).toBe("15000.00");
  });
  it("deletes an expense and recomputes history without altering payroll", async () => {
    expect((await call(`/entries/${expense}`, "DELETE")).status).toBe(200);
    const report = (await call("/report?month=9&year=2026")).data;
    expect(report.householdTotal).toBe("0.00");
    expect(report.salaryTotal).toBe("20000.00");
    expect(report.totalExpenditure).toBe("20000.00");
    expect((await call(`/entries/${expense}`, "DELETE")).status).toBe(404);
  });
}, 15000);
