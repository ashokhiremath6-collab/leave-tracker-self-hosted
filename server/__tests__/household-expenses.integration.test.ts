import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { previousSalaryMonth } from "../../shared/salary-payments";
import { toPaisa } from "../../shared/household-expenses";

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
  let vendorRoot: string, vendorSub: string, vendorElse: string, vendorId: string, vendorEntry: string;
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
    const [{ householdDb: connection, householdPool }, tables, { householdRouter }, { isAdmin }, { salaryPaymentRouter }] = await Promise.all([
      import("../household-db"), import("../../shared/schema"), import("../household-expenses"), import("../replitAuth"), import("../salary-payments"),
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
      req.dbUser = { role: req.get("X-Test-Role"), employeeId } as any;
      next();
    });
    app.use("/salary-payments", (req, res, next) => req.isAuthenticated() ? next() : res.status(401).json({ error: "Unauthorized" }), salaryPaymentRouter);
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
        await db.delete(schema.householdVendorCategories).where(eq(schema.householdVendorCategories.tenantId, id));
        await db.delete(schema.householdVendors).where(eq(schema.householdVendors.tenantId, id));
        // Leaf-to-root removal respects the self-referencing category FK.
        for (const level of [3, 2, 1]) {
          const rows = await db.select().from(schema.householdCategories).where(eq(schema.householdCategories.tenantId, id));
          for (const row of rows.filter(item => item.level === level)) await db.delete(schema.householdCategories).where(eq(schema.householdCategories.id, row.id));
        }
        await db.delete(schema.loanTransactions).where(eq(schema.loanTransactions.tenantId, id));
        await db.delete(schema.salaryPeriodPayments).where(eq(schema.salaryPeriodPayments.tenantId, id));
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

  it("Salary page and Household display the same default without adding a payment record", async () => {
    const salary = await call(`/salary-payments/${employeeId}?month=8&year=2026`);
    expect(salary.status).toBe(200);
    expect(salary.data.salaryDue).toBe("20000.00");
    expect(salary.data.salaryPaid).toBe("20000.00");
    expect(salary.data.source).toBe("assumed");
    const report = (await call("/report?month=8&year=2026")).data;
    expect(report.salaryTotal).toBe(salary.data.salaryPaid);
    expect(report.salaryRecords[0].source).toBe("assumed");
    expect(report.warnings.some((warning: string) => warning.includes("no recorded salary"))).toBe(false);
    expect((await db.select().from(schema.salaryPeriodPayments).where(eq(schema.salaryPeriodPayments.tenantId, tenant)))).toHaveLength(0);
  });

  it("saving and editing Salary Paid updates Household without duplicating legacy payroll or recoveries", async () => {
    const path = `/salary-payments/${employeeId}`;
    const existing = await db.select().from(schema.loanTransactions).where(eq(schema.loanTransactions.tenantId, tenant));
    let result = await call(path, "PUT", { month: 9, year: 2026, salaryPaid: "18000.25", paymentDate: "2026-09-30", notes: "Actual cash paid" });
    expect(result.status).toBe(200);
    expect(result.data.source).toBe("saved");
    let report = (await call("/report?month=9&year=2026")).data;
    expect(report.salaryTotal).toBe("18000.25");
    expect(report.totalExpenditure).toBe("18000.25");
    expect(report.loansTotal).toBe("5000.00");
    expect(report.advancesTotal).toBe("2000.00");
    result = await call(path, "PUT", { month: 9, year: 2026, salaryPaid: "17000.50", paymentDate: "2026-09-29", notes: "Correction" });
    expect(result.status).toBe(200);
    report = (await call("/report?month=9&year=2026")).data;
    expect(report.salaryTotal).toBe("17000.50");
    expect(report.salaryRecords).toHaveLength(1);
    expect((await db.select().from(schema.salaryPeriodPayments).where(eq(schema.salaryPeriodPayments.tenantId, tenant)))).toHaveLength(1);
    expect(await db.select().from(schema.loanTransactions).where(eq(schema.loanTransactions.tenantId, tenant))).toEqual(existing);
  });

  it("salary read/write access is tenant-scoped and employee access is read-only", async () => {
    const path = `/salary-payments/${employeeId}?month=9&year=2026`;
    expect((await call(path, "GET", undefined, tenant, "employee")).status).toBe(200);
    expect((await call("/salary-payments/not-my-employee?month=9&year=2026", "GET", undefined, tenant, "employee")).status).toBe(403);
    expect((await call(path, "GET", undefined, tenant, "anonymous")).status).toBe(401);
    const value = { month: 9, year: 2026, salaryPaid: "1.00", paymentDate: "2026-09-30" };
    expect((await call(`/salary-payments/${employeeId}`, "PUT", value, tenant, "employee")).status).toBe(403);
    expect((await call(path, "GET", undefined, otherTenant)).status).toBe(404);
    expect((await call(`/salary-payments/${employeeId}`, "PUT", value, otherTenant)).status).toBe(404);
    expect((await call(`/salary-payments/${employeeId}`, "PUT", { ...value, salaryPaid: "-1" })).status).toBe(400);
    expect((await call(`/salary-payments/${employeeId}`, "PUT", { ...value, paymentDate: "2026-10-01" })).status).toBe(400);
  });
  it("shows a last-month salary summary by default and employee breakdown for other months", async () => {
    const previous = previousSalaryMonth();
    const defaultReport = await call("/salary-payments/summary");
    expect(defaultReport.status).toBe(200);
    expect(defaultReport.data.period).toMatchObject(previous);
    const august = await call("/salary-payments/summary?month=8&year=2026");
    expect(august.status).toBe(200);
    expect(august.data).toMatchObject({ employeeCount: 1, monthlySalaryTotal: "20000.00", overtimeTotal: "0.00", salaryDueTotal: "20000.00", salaryPaidTotal: "20000.00" });
    expect(august.data.employees[0]).toMatchObject({ employeeId, source: "assumed", salaryPaid: "20000.00" });
    const september = (await call("/salary-payments/summary?month=9&year=2026")).data;
    const household = (await call("/report?month=9&year=2026")).data;
    expect(september.salaryPaidTotal).toBe(household.salaryTotal);
    expect(september.employees[0].salaryPaid).toBe("17000.50");
    expect(september.employees[0].source).toBe("saved");
    const beforeJoin = (await call("/salary-payments/summary?month=12&year=2025")).data;
    expect(beforeJoin).toMatchObject({ employeeCount: 0, salaryPaidTotal: "0.00", employees: [] });
  });

  it("keeps organisation salary summaries admin-only and isolated by tenant", async () => {
    expect((await call("/salary-payments/summary", "GET", undefined, tenant, "anonymous")).status).toBe(401);
    expect((await call("/salary-payments/summary", "GET", undefined, tenant, "employee")).status).toBe(403);
    expect((await call("/salary-payments/summary?month=9&year=2026", "GET", undefined, otherTenant)).data).toMatchObject({ employeeCount: 0, salaryPaidTotal: "0.00", employees: [] });
    expect((await call("/salary-payments/summary?month=13&year=2026")).status).toBe(400);
    expect((await call("/salary-payments/summary?month=9&year=invalid")).status).toBe(400);
  });

  it("enters regular vendors and allocates them to categories and subcategories", async () => {
    expect((await call("/vendors")).data).toEqual([]);
    expect((await call("/vendors", "GET", undefined, tenant, "employee")).status).toBe(403);
    expect((await call("/vendors", "GET", undefined, tenant, "anonymous")).status).toBe(401);
    vendorRoot = (await call("/categories", "POST", { name: "Vendor groceries" })).data.id;
    vendorSub = (await call("/categories", "POST", { name: "Milk", parentId: vendorRoot })).data.id;
    vendorElse = (await call("/categories", "POST", { name: "Vendor utilities" })).data.id;
    const saved = await call("/vendors", "POST", { name: " Regular shop ", categoryIds: [vendorRoot, vendorSub] });
    expect(saved.status).toBe(201);
    vendorId = saved.data.id;
    expect(saved.data).toMatchObject({ name: "Regular shop", archived: false, categoryIds: [vendorRoot, vendorSub] });
    expect((await call("/vendors")).data).toEqual([saved.data]);
    expect((await call("/vendors", "POST", { name: "regular SHOP", categoryIds: [vendorRoot] })).status).toBe(409);
    expect((await call("/vendors", "POST", { name: "No allocation", categoryIds: [] })).status).toBe(400);
  });

  it("isolates vendor records and category allocations by organisation", async () => {
    expect((await call("/vendors", "GET", undefined, otherTenant)).data).toEqual([]);
    expect((await call(`/vendors/${vendorId}`, "PUT", { name: "Wrong tenant" }, otherTenant)).status).toBe(404);
    expect((await call("/vendors", "POST", { name: "Wrong category", categoryIds: [vendorRoot] }, otherTenant)).status).toBe(400);
    const changed = await call(`/vendors/${vendorId}`, "PUT", { categoryIds: [vendorRoot] });
    expect(changed.status).toBe(200);
    expect(changed.data.categoryIds).toEqual([vendorRoot]);
    expect((await call(`/vendors/${vendorId}`, "PUT", { categoryIds: ["not-a-category"] })).status).toBe(400);
    expect((await call("/vendors")).data[0].categoryIds).toEqual([vendorRoot]);
  });

  it("selects category vendors server-side, inherits them in subcategories, and rejects unrelated vendors", async () => {
    const input = { expenseDate: "2026-10-01", amount: "25.50", description: "Regular vendor fixture", categoryId: vendorRoot, subcategoryId: vendorSub, vendorId, vendorMode: "regular", vendor: "Spoofed label" };
    const saved = await call("/entries", "POST", input);
    expect(saved.status).toBe(201);
    vendorEntry = saved.data.id;
    expect(saved.data).toMatchObject({ vendorId, vendor: "Regular shop" });
    expect(saved.data).not.toHaveProperty("vendorMode");
    expect((await call("/entries", "POST", { ...input, categoryId: vendorElse, subcategoryId: null })).status).toBe(400);
    const otherRoot = (await call("/categories", "POST", { name: "Other tenant root" }, otherTenant)).data.id;
    expect((await call("/entries", "POST", { ...input, categoryId: otherRoot, subcategoryId: null }, otherTenant)).status).toBe(400);
    expect((await call("/report?month=10&year=2026")).data.entries.find((entry: any) => entry.id === vendorEntry).vendor).toBe("Regular shop");
  });

  it("preserves past vendor names through rename/archive and editing old expenses", async () => {
    expect((await call(`/vendors/${vendorId}`, "PUT", { name: "Renamed shop", archived: true })).status).toBe(200);
    const input = { expenseDate: "2026-10-01", amount: "26.00", description: "Edited fixture", categoryId: vendorRoot, subcategoryId: vendorSub, vendorId, vendor: "Regular shop" };
    expect((await call("/entries", "POST", input)).status).toBe(400);
    const updated = await call(`/entries/${vendorEntry}`, "PUT", input);
    expect(updated.status).toBe(200);
    expect(updated.data.vendor).toBe("Regular shop");
    expect((await call(`/entries/${vendorEntry}`, "PUT", { ...input, categoryId: vendorElse, subcategoryId: null })).status).toBe(400);
    expect((await call(`/vendors/${vendorId}`, "PUT", { archived: false })).status).toBe(200);
    const fresh = await call("/entries", "POST", input);
    expect(fresh.status).toBe(201);
    expect(fresh.data.vendor).toBe("Renamed shop");
  });

  it("requires the Other name and preserves one-off vendor text without adding a regular vendor", async () => {
    const input = { expenseDate: "2026-10-01", amount: "11.00", description: "Other vendor fixture", categoryId: vendorElse, vendorMode: "other", vendorId: null };
    expect((await call("/entries", "POST", { ...input, vendor: " " })).status).toBe(400);
    const saved = await call("/entries", "POST", { ...input, vendor: " New one-off shop " });
    expect(saved.status).toBe(201);
    expect(saved.data).toMatchObject({ vendorId: null, vendor: "New one-off shop" });
    expect((await call("/vendors")).data).toHaveLength(1);
    expect((await call(`/entries/${vendorEntry}`, "PUT", { ...input, vendor: "New one-off shop" })).status).toBe(200);
    const updated = (await call("/report?month=10&year=2026")).data.entries.find((entry: any) => entry.id === vendorEntry);
    expect(updated).toMatchObject({ vendorId: null, vendor: "New one-off shop" });
  });
  it("saves multiple item quantities under one expense total and supports editing and removing them", async () => {
    const input = { expenseDate: "2026-10-01", amount: "4150.00", description: "Vegetable purchase", categoryId: vendorElse };
    const items = [{ name: "Tomatoes", quantity: "2.50", unit: "kg" }, { name: "Potatoes", quantity: "3", unit: "kg" }, { name: "Spinach", quantity: "4", unit: "bunches" }];
    const before = (await call("/report?month=10&year=2026")).data;
    const created = await call("/entries", "POST", { ...input, items });
    expect(created.status).toBe(201);
    expect(created.data.items).toEqual(items);
    expect(Number(created.data.quantity)).toBe(2.5);
    expect(created.data.unit).toBe("kg");
    const after = (await call("/report?month=10&year=2026")).data;
    expect(toPaisa(after.householdTotal) - toPaisa(before.householdTotal)).toBe(BigInt(415000));
    expect(after.entries.filter((entry: any) => entry.id === created.data.id)).toHaveLength(1);
    expect(after.entries.find((entry: any) => entry.id === created.data.id).items).toEqual(items);
    const changedItems = [{ ...items[0], quantity: "1.25" }, { name: "Beans", quantity: "2", unit: null }];
    const edited = await call(`/entries/${created.data.id}`, "PUT", { ...input, items: changedItems });
    expect(edited.status).toBe(200);
    expect(edited.data).toMatchObject({ items: changedItems, amount: "4150.00" });
    expect((await call("/report?month=10&year=2026")).data.householdTotal).toBe(after.householdTotal);
    const cleared = await call(`/entries/${created.data.id}`, "PUT", { ...input, items: [] });
    expect(cleared.data).toMatchObject({ items: [], quantity: null, unit: null, amount: "4150.00" });
  });

  it("validates item rows and retains legacy quantity fields when itemisation is omitted", async () => {
    const input = { expenseDate: "2026-10-01", amount: "10.00", description: "Legacy quantity fixture", categoryId: vendorElse, quantity: "2", unit: "kg" };
    for (const item of [{ name: "", quantity: "2" }, { name: "Beans", quantity: "0" }, { name: "Beans", quantity: "-1" }]) {
      expect((await call("/entries", "POST", { ...input, items: [item] })).status).toBe(400);
    }
    const legacy = await call("/entries", "POST", input);
    expect(legacy.status).toBe(201);
    expect(legacy.data.items).toEqual([]);
    const edit = await call(`/entries/${legacy.data.id}`, "PUT", { ...input, description: "Updated legacy description" });
    expect(Number(edit.data.quantity)).toBe(2);
    expect(edit.data.unit).toBe("kg");
    const unitOnly = await call("/entries", "POST", { ...input, quantity: null });
    const retained = await call(`/entries/${unitOnly.data.id}`, "PUT", { ...input, quantity: null, description: "Updated unit-only description" });
    expect(retained.data).toMatchObject({ quantity: null, unit: "kg", items: [] });
  });
  it("calculates priced expense totals on the server, recomputes edits and supports a grouped quick total", async () => {
    const input = { expenseDate: "2026-10-01", amount: "4150.00", description: "Priced vegetables", categoryId: vendorElse };
    const items = [{ name: "Tomatoes", quantity: "2.5", unit: "kg", rate: "40.10" }, { name: "Beans", quantity: "3", unit: "kg", rate: "10" }];
    const before = (await call("/report?month=10&year=2026")).data.householdTotal;
    const created = await call("/entries", "POST", { ...input, items });
    expect(created.status).toBe(201);
    expect(created.data.amount).toBe("130.25");
    expect(created.data.items[1].rate).toBe("10.00");
    expect(toPaisa((await call("/report?month=10&year=2026")).data.householdTotal) - toPaisa(before)).toBe(BigInt(13025));
    const edited = await call(`/entries/${created.data.id}`, "PUT", { ...input, items: [{ ...items[0], quantity: "1.25" }, items[1]] });
    expect(edited.data.amount).toBe("80.13");
    const metadata = await call(`/entries/${created.data.id}`, "PUT", { ...input, description: "Updated description only" });
    expect(metadata.data.amount).toBe("80.13");
    const grouped = await call(`/entries/${created.data.id}`, "PUT", { ...input, amount: "600", items: [], quantity: null, unit: null });
    expect(grouped.data).toMatchObject({ amount: "600.00", items: [], quantity: null, unit: null });
    expect(toPaisa((await call("/report?month=10&year=2026")).data.householdTotal) - toPaisa(before)).toBe(BigInt(60000));
    expect((await call("/entries", "POST", { ...input, items: [{ ...items[0], rate: "abc" }] })).status).toBe(400);
    expect((await call("/entries", "POST", { ...input, items: [items[0], { name: "Other", quantity: "1" }] })).status).toBe(400);
  });
  it("permanently deletes unused archived and active categories without changing expenditure", async () => {
    const before = (await call("/report?month=10&year=2026")).data.householdTotal;
    const created = await call("/categories", "POST", { name: "Unused archived deletion fixture" });
    const id = created.data.id;
    expect((await call(`/categories/${id}`, "PUT", { archived: true })).status).toBe(200);
    expect((await call(`/categories/${id}`, "DELETE")).status).toBe(200);
    expect((await call("/categories")).data.some((category: any) => category.id === id)).toBe(false);
    const report = (await call("/report?month=10&year=2026")).data;
    expect(JSON.stringify(report)).not.toContain(id);
    expect(report.householdTotal).toBe(before);
    expect((await call(`/categories/${id}`, "DELETE")).status).toBe(404);
    const active = await call("/categories", "POST", { name: "Unused active deletion fixture" });
    expect((await call(`/categories/${active.data.id}`, "DELETE")).status).toBe(200);
  });
  it("protects saved expense history and requires child categories to be deleted first", async () => {
    expect((await call(`/categories/${vendorElse}`, "DELETE")).status).toBe(409);
    expect((await call("/categories")).data.some((category: any) => category.id === vendorElse)).toBe(true);
    const parent = (await call("/categories", "POST", { name: "Deletion parent fixture" })).data;
    const child = (await call("/categories", "POST", { name: "Deletion child fixture", parentId: parent.id })).data;
    expect((await call(`/categories/${parent.id}`, "DELETE")).status).toBe(409);
    expect((await call(`/categories/${child.id}`, "DELETE")).status).toBe(200);
    expect((await call(`/categories/${parent.id}`, "DELETE")).status).toBe(200);
  });
  it("removes deleted category allocations without deleting regular vendors and enforces tenant/admin access", async () => {
    const category = (await call("/categories", "POST", { name: "Unused vendor allocation fixture" })).data;
    const original = (await call("/vendors")).data.find((vendor: any) => vendor.id === vendorId);
    expect((await call(`/vendors/${vendorId}`, "PUT", { categoryIds: [...original.categoryIds, category.id] })).status).toBe(200);
    expect((await call(`/categories/${category.id}`, "DELETE", undefined, tenant, "anonymous")).status).toBe(401);
    expect((await call(`/categories/${category.id}`, "DELETE", undefined, tenant, "employee")).status).toBe(403);
    expect((await call(`/categories/${category.id}`, "DELETE", undefined, otherTenant)).status).toBe(404);
    expect((await call(`/categories/${category.id}`, "DELETE")).status).toBe(200);
    const remaining = (await call("/vendors")).data.find((vendor: any) => vendor.id === vendorId);
    expect(remaining.name).toBe(original.name);
    expect(new Set(remaining.categoryIds)).toEqual(new Set(original.categoryIds));
  });
}, 15000);
