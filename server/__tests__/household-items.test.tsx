import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExpenseItems } from "../../client/src/components/household/ExpenseItems";
import { expenseInputSchema, expenseItemAmount, expenseItemsTotal } from "../../shared/household-expenses";
import { ExpenseForm } from "../../client/src/components/household/ExpenseForm";
import { Router } from "wouter";

vi.mock("../../client/src/contexts/TenantContext", () => ({ useTenant: () => ({ tenantPath: (path: string) => `/test${path}` }) }));

const input = { expenseDate: "2026-10-07", description: "Vegetables", amount: "4150", categoryId: "vegetables" };
describe("Household expense items", () => {
  it("validates names and positive fractional quantities without deriving a new purchase amount", () => {
    const parsed = expenseInputSchema.parse({ ...input, items: [{ name: " Tomatoes ", quantity: "0.7500", unit: " kg " }, { name: "Spinach", quantity: "3" }] });
    expect(parsed.amount).toBe("4150.00");
    expect(parsed.items).toEqual([{ name: "Tomatoes", quantity: "0.7500", unit: "kg" }, { name: "Spinach", quantity: "3", unit: null }]);
    expect(expenseInputSchema.safeParse({ ...input, items: [{ name: "Beans", quantity: "1.00001" }] }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ ...input, items: Array.from({ length: 101 }, () => ({ name: "Beans", quantity: "1" })) }).success).toBe(false);
  });
  it("renders repeatable item controls while leaving the whole-purchase total unchanged", () => {
    const html = renderToStaticMarkup(<ExpenseItems items={[
      { id: "a", name: "Tomatoes", quantity: "2.5", unit: "kg" },
      { id: "b", name: "Spinach", quantity: "3", unit: "bunches" },
    ]} onAdd={() => {}} onChange={() => {}} onRemove={() => {}} />);
    expect(html).toContain("Add item");
    expect(html).toContain('value="Tomatoes"');
    expect(html).toContain('value="Spinach"');
    expect(html).toContain('value="2.5"');
    expect(html).toContain('value="bunches"');
    expect(html).toContain("Actions for item 2");
    expect(html).toContain("Rate");
    expect(html).toContain("Calculated item amount");
  });
  it("calculates exact quantity times rate and sums rounded item amounts", () => {
    expect(expenseItemAmount({ quantity: "2.5", rate: "40" })).toBe("100.00");
    expect(expenseItemAmount({ quantity: "1.25", rate: "40.10" })).toBe("50.13");
    expect(expenseItemsTotal([{ quantity: "0.5", rate: "0.01" }, { quantity: "0.5", rate: "0.01" }])).toBe("0.02");
    expect(expenseItemAmount({ quantity: "3", rate: "0" })).toBe("0.00");
    expect(expenseItemsTotal([{ quantity: "1", rate: "40" }, { quantity: "2" }])).toBeNull();
    expect(expenseInputSchema.parse({ ...input, items: [{ name: "Tomatoes", quantity: "2.5", rate: "40" }] }).amount).toBe("100.00");
  });
  it("rejects missing, invalid and overflowing rates rather than saving a guessed total", () => {
    for (const rate of ["-1", "abc", "1.001", ""]) {
      expect(expenseInputSchema.safeParse({ ...input, items: [{ name: "Beans", quantity: "2", rate }] }).success).toBe(false);
    }
    expect(expenseInputSchema.safeParse({ ...input, items: [{ name: "Beans", quantity: "2", rate: "1" }, { name: "Other", quantity: "1" }] }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ ...input, items: [{ name: "Beans", quantity: "9999999999", rate: "999999999999" }] }).success).toBe(false);
  });
  it("offers Quick total by default without demanding any item details", () => {
    const html = renderToStaticMarkup(<Router ssrPath="/test/household-expenses"><ExpenseForm
      initial={null} categories={[]} vendors={[]} vendorLoading={false} vendorError={null}
      onRetryVendors={() => {}} saving={false} apiError={null} onCancel={() => {}} onSubmit={() => {}}
    /></Router>);
    expect(html).toContain("Quick total");
    expect(html).toContain("Itemised");
    expect(html).toContain('id="expense-amount"');
    expect(html).not.toContain("expense-item-rate-");
    expect(expenseInputSchema.parse({ ...input, items: [], quantity: null, unit: null }).amount).toBe("4150.00");
  });
});
