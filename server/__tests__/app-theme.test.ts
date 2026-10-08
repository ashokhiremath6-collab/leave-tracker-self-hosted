import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("client/src/styles/app-theme.css", "utf8");
const app = readFileSync("client/src/App.tsx", "utf8");
describe("Shared app visual theme", () => {
  it("covers all three signed-in role shells without changing routes", () => {
    expect(app.match(/className="app-shell min-h-screen/g)).toHaveLength(3);
    expect(app.match(/className="app-page max-w-6xl/g)).toHaveLength(3);
    expect(app).toContain('path="/t/:slug/employees/:id/edit"');
    expect(app).toContain('path="/t/:slug/household-expenses/categories"');
  });
  it("shares the dashboard palette across legacy brand controls", () => {
    expect(css).toContain("--page: #f3f2eb");
    expect(css).toContain("--paper: #fffefa");
    for (const color of ["blue", "purple", "indigo"]) expect(css).toContain(`.bg-${color}-600`);
    expect(css).toContain("--primary:");
  });
  it("leaves destructive and caution utility colours semantic", () => {
    expect(css).not.toMatch(/\.bg-red-\d+/);
    expect(css).not.toMatch(/\.bg-amber-\d+/);
    expect(css).not.toMatch(/\.text-red-\d+/);
    expect(css).toContain("focus-visible");
  });
  it("keeps the employee table horizontally accessible and honours reduced motion", () => {
    expect(css).toContain(".employee-table-scroll");
    expect(css).toContain("overflow-x: auto");
    expect(css).toContain("prefers-reduced-motion");
    expect(readFileSync("client/src/pages/EmployeeList.tsx", "utf8")).toContain('employee-table min-w-full');
  });
});
