import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { HouseholdReturnBar, householdDetailPath, householdSalaryPath, openedFromHousehold } from "../../client/src/components/household/HouseholdReturnBar";

describe("Household return navigation", () => {
  it("renders an explicit sticky return link within the same organisation", () => {
    const html = renderToStaticMarkup(<Router ssrPath="/t/example/household-expenses/categories">
      <HouseholdReturnBar href="/t/example/household-expenses" />
    </Router>);
    expect(html).toContain('href="/t/example/household-expenses"');
    expect(html).toContain("Back to Household Expenses");
    expect(html).toContain("sticky top-0");
    expect(html).toContain('aria-label="Return to household expenses"');
  });

  it("marks loan links for a return button without losing the selected record", () => {
    const path = householdDetailPath({ employeeId: "staff /1", id: "payment &2" });
    const search = path.slice(path.indexOf("?"));
    expect(new URLSearchParams(search).get("employeeId")).toBe("staff /1");
    expect(new URLSearchParams(search).get("transactionId")).toBe("payment &2");
    expect(openedFromHousehold(search)).toBe(true);
  });

  it("opens salary figures on the Salary page for the same employee and reporting month", () => {
    const path = householdSalaryPath({ employeeId: "staff /1" }, { month: 9, year: 2026 });
    expect(path.startsWith("/salary-structure?")).toBe(true);
    const search = path.slice(path.indexOf("?"));
    expect(new URLSearchParams(search).get("employeeId")).toBe("staff /1");
    expect(new URLSearchParams(search).get("month")).toBe("9");
    expect(new URLSearchParams(search).get("year")).toBe("2026");
    expect(openedFromHousehold(search)).toBe(true);
  });

  it("leaves ordinary Loans & Advances navigation unchanged", () => {
    expect(openedFromHousehold("")).toBe(false);
    expect(openedFromHousehold("?transactionId=payment")).toBe(false);
    expect(openedFromHousehold("?from=other-page")).toBe(false);
  });
});
