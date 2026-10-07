import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ExpenseItems } from "../../client/src/components/household/ExpenseItems";
import { expenseInputSchema } from "../../shared/household-expenses";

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
    expect(html).toContain("total for the whole purchase");
  });
});
