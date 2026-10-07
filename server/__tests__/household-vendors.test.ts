import { describe, expect, it } from "vitest";
import { eligibleVendors, expenseInputSchema, vendorInputSchema, vendorUpdateSchema } from "../../shared/household-expenses";

describe("Category-linked household vendors", () => {
  const vendors = [
    { id: "a", name: "Main shop", archived: false, categoryIds: ["groceries"] },
    { id: "b", name: "Milk shop", archived: false, categoryIds: ["milk"] },
    { id: "c", name: "Electricity", archived: false, categoryIds: ["utilities"] },
    { id: "d", name: "Closed shop", archived: true, categoryIds: ["groceries"] },
  ];
  it("filters automatically for the chosen category and its selected descendants", () => {
    expect(eligibleVendors(vendors, [])).toEqual([]);
    expect(eligibleVendors(vendors, ["groceries"]).map(vendor => vendor.id)).toEqual(["a"]);
    expect(eligibleVendors(vendors, ["groceries", "milk"]).map(vendor => vendor.id)).toEqual(["a", "b"]);
    expect(eligibleVendors(vendors, ["utilities"]).map(vendor => vendor.id)).toEqual(["c"]);
  });
  it("supports one regular vendor allocated to multiple categories without duplicate options", () => {
    expect(eligibleVendors([{ ...vendors[0], categoryIds: ["groceries", "milk"] }], ["groceries", "milk"])).toHaveLength(1);
  });
  it("validates named regular vendors and at least one unique allocation", () => {
    expect(vendorInputSchema.safeParse({ name: "Shop", categoryIds: ["groceries"] }).success).toBe(true);
    expect(vendorInputSchema.safeParse({ name: " ", categoryIds: ["groceries"] }).success).toBe(false);
    expect(vendorInputSchema.safeParse({ name: "Shop", categoryIds: [] }).success).toBe(false);
    expect(vendorInputSchema.safeParse({ name: "Shop", categoryIds: ["groceries", "groceries"] }).success).toBe(false);
    expect(vendorUpdateSchema.safeParse({ categoryIds: ["milk"] }).success).toBe(true);
    expect(vendorUpdateSchema.safeParse({}).success).toBe(false);
  });
  it("requires a typed Other name or selected regular vendor, while accepting old optional vendor records", () => {
    const input = { expenseDate: "2026-10-07", amount: "1.00", description: "Milk", categoryId: "groceries" };
    expect(expenseInputSchema.safeParse(input).success).toBe(true);
    expect(expenseInputSchema.safeParse({ ...input, vendorMode: "other", vendor: " " }).success).toBe(false);
    expect(expenseInputSchema.safeParse({ ...input, vendorMode: "regular", vendorId: null }).success).toBe(false);
    const other = expenseInputSchema.parse({ ...input, vendorMode: "other", vendor: " New shop " });
    expect(other.vendor).toBe("New shop");
    expect(other).not.toHaveProperty("vendorMode");
  });
});
