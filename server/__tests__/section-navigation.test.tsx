import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Router } from "wouter";
import { readFileSync } from "node:fs";
import { SectionNavLink, isSectionActive } from "../../client/src/components/SectionNavLink";

describe("Clear section identification", () => {
  it("matches section children without selecting the dashboard or a similarly named section", () => {
    expect(isSectionActive("/t/demo/overtime", "/t/demo/")).toBe(false);
    expect(isSectionActive("/t/demo/", "/t/demo")).toBe(true);
    expect(isSectionActive("/t/demo/attendance/history?month=9", "/t/demo/attendance/")).toBe(true);
    expect(isSectionActive("/t/demo/late-attendance", "/t/demo/attendance")).toBe(false);
    expect(isSectionActive("/t/demo/household-expenses/categories", "/t/demo/household-expenses")).toBe(true);
    expect(isSectionActive("/t/demo/employees/staff/edit", "/t/demo/employees")).toBe(true);
    expect(isSectionActive("/t/demo/employees-new", "/t/demo/employees")).toBe(false);
  });
  it("renders only the current section with an obvious solid background, white text and aria-current", () => {
    const html = renderToStaticMarkup(<Router ssrPath="/t/demo/overtime"><nav>
      <SectionNavLink href="/t/demo/">Dashboard</SectionNavLink>
      <SectionNavLink href="/t/demo/overtime" data-testid="current" onClick={() => {}}>Overtime</SectionNavLink>
      <SectionNavLink href="/t/demo/attendance">Attendance</SectionNavLink>
    </nav></Router>);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/t/demo/overtime"');
    expect(html).toContain('data-testid="current"');
    expect(html).toContain("!bg-[#2b4942]");
    expect(html).toContain("!text-white");
    expect(html).toContain("hover:!text-white");
  });
  it("shows missing section titles before the employee selection content", () => {
    for (const [page, title] of [["Overtime", "Overtime"], ["LoansAndAdvances", "Loans &amp; Advances"], ["LateAttendance", "Late Attendance"]]) {
      const source = readFileSync(`client/src/pages/${page}.tsx`, "utf8");
      expect(source).toMatch(new RegExp(`return \\(\\s*<div className="space-y-6">\\s*<h1[^>]*>${title}</h1>`));
    }
    expect(readFileSync("client/src/App.tsx", "utf8")).toContain(">My Dashboard</h1>");
  });
});
