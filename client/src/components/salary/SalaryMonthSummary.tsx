import React from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, CalendarDays, CircleHelp, RotateCw, UsersRound } from "lucide-react";
import type { SalaryMonthSummary as SalaryMonthSummaryData } from "@shared/salary-payments";
import { indiaToday } from "@shared/household-expenses";

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function money(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return `₹${value}`;
  return `₹${match[1]}${BigInt(match[2]).toLocaleString("en-IN")}.${(match[3] || "").padEnd(2, "0")}`;
}

function sourceLabel(source: SalaryMonthSummaryData["employees"][number]["source"]) {
  if (source === "assumed") return "Assumed · due = paid";
  if (source === "saved") return "Saved adjustment";
  return "Existing recorded payment";
}

type Props = {
  month: number;
  year: number;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
  query: UseQueryResult<SalaryMonthSummaryData>;
  initialUrlYear?: number;
  onSelectEmployee: (employeeId: string) => void;
  employeeRoles?: Record<string, string | null | undefined>;
};

export function SalaryMonthSummary({
  month,
  year,
  onMonthChange,
  onYearChange,
  query,
  initialUrlYear,
  onSelectEmployee,
  employeeRoles = {},
}: Props) {
  const currentYear = Number(indiaToday().slice(0, 4));
  const availableYears = Array.from({ length: currentYear - 1899 }, (_, index) => currentYear - index);
  if (initialUrlYear && !availableYears.includes(initialUrlYear)) {
    availableYears.push(initialUrlYear);
    availableYears.sort((a, b) => b - a);
  }
  const data = query.error ? undefined : query.data;

  return (
    <section className="mb-8 overflow-hidden rounded-2xl border border-[#c9ded7] bg-[#fbfdfb] shadow-[0_12px_32px_rgba(22,68,56,0.08)]">
      <div className="relative overflow-hidden border-b border-[#dce9e3] bg-[#eaf3ee] px-5 py-5 sm:px-7">
        <div className="pointer-events-none absolute -right-8 -top-16 h-48 w-48 rounded-full border-[1px] border-[#c1d9ce] opacity-70" />
        <div className="pointer-events-none absolute -right-1 top-2 h-32 w-32 rounded-full border-[1px] border-[#c1d9ce] opacity-60" />
        <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#447666]">
              <CalendarDays size={14} /> Organisation payroll
            </p>
            <h2 className="font-semibold tracking-tight text-[#153e33] sm:text-2xl">
              {monthNames[month - 1]} {year}
            </h2>
            <p className="mt-1 text-sm text-[#58766c]">Whole-household salary snapshot</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="sr-only" htmlFor="report-month">Reporting month</label>
            <select
              id="report-month"
              value={month}
              onChange={event => onMonthChange(Number(event.target.value))}
              className="min-h-11 min-w-36 rounded-xl border border-[#b9d0c6] bg-[#fbfdfb] px-3 text-sm font-medium text-[#214b3e] outline-none transition focus:border-[#397461] focus:ring-2 focus:ring-[#397461]/20"
            >
              {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
            </select>
            <label className="sr-only" htmlFor="report-year">Reporting year</label>
            <select
              id="report-year"
              value={year}
              onChange={event => onYearChange(Number(event.target.value))}
              className="min-h-11 min-w-24 rounded-xl border border-[#b9d0c6] bg-[#fbfdfb] px-3 text-sm font-medium text-[#214b3e] outline-none transition focus:border-[#397461] focus:ring-2 focus:ring-[#397461]/20"
            >
              {availableYears.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>
      </div>

      {query.isLoading && (
        <div aria-label="Loading organisation payroll" className="space-y-4 p-5 sm:p-7">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map(item => <div key={item} className="h-24 animate-pulse rounded-xl bg-[#edf3ef]" />)}
          </div>
          <div className="h-14 animate-pulse rounded-xl bg-[#edf3ef]" />
        </div>
      )}

      {query.error && (
        <div role="alert" className="m-5 flex flex-col items-start gap-3 rounded-xl border border-[#e8c9bc] bg-[#fff7f3] p-4 text-sm text-[#814a36] sm:m-7 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2"><AlertCircle size={17} /> Could not load payroll for {monthNames[month - 1]} {year}. No totals are shown.</span>
          <button type="button" onClick={() => query.refetch()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d5a997] px-3 font-semibold hover:bg-white">
            <RotateCw size={14} /> Retry
          </button>
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-7 lg:grid-cols-4">
            <div className="rounded-xl border border-[#e0eae5] bg-white px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#668177]">Monthly salaries</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#214c3f]">{money(data.monthlySalaryTotal)}</p>
            </div>
            <div className="rounded-xl border border-[#e0eae5] bg-white px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#668177]">Overtime</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#214c3f]">{money(data.overtimeTotal)}</p>
            </div>
            <div className="rounded-xl border border-[#e0eae5] bg-white px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#668177]">Salary due</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#214c3f]">{money(data.salaryDueTotal)}</p>
            </div>
            <div className="rounded-xl border border-[#b9d4c8] bg-[#eaf3ee] px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#4d7667]">Salary paid*</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#173f33]">{money(data.salaryPaidTotal)}</p>
            </div>
          </div>

          <div className="mx-5 mb-5 flex items-start gap-2 rounded-xl bg-[#f2f4ed] px-4 py-3 text-xs leading-5 text-[#5e6d58] sm:mx-7 sm:mb-7">
            <CircleHelp size={15} className="mt-0.5 shrink-0 text-[#547761]" />
            <span><strong className="font-semibold text-[#405a46]">*Reporting note:</strong> assumed salary paid is set equal to salary due for reporting only. It is not confirmation that payment was received.</span>
          </div>

          <div className="border-t border-[#dce9e3]">
            <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-7">
              <div>
                <h3 className="font-semibold text-[#1c4438]">Employee breakdown</h3>
                <p className="mt-0.5 text-xs text-[#71877e]">Select a name to open their salary details.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf3ee] px-3 py-1.5 text-xs font-semibold text-[#376555]">
                <UsersRound size={14} /> {data.employeeCount} {data.employeeCount === 1 ? "employee" : "employees"}
              </span>
            </div>

            {data.employees.length === 0 ? (
              <div className="mx-5 mb-6 flex flex-col items-center rounded-xl border border-dashed border-[#cbdcd3] bg-[#f7faf8] px-5 py-8 text-center sm:mx-7">
                <UsersRound size={22} className="mb-2 text-[#759387]" />
                <p className="font-medium text-[#35584b]">No employee payroll for this month</p>
                <p className="mt-1 text-sm text-[#778a81]">Choose another reporting period to review its breakdown.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] border-collapse text-left">
                  <thead>
                    <tr className="border-y border-[#e1ebe6] bg-[#f5f8f6] text-[10px] font-bold uppercase tracking-[0.12em] text-[#75877e]">
                      <th className="px-5 py-3 font-semibold sm:px-7">Employee</th>
                      <th className="px-3 py-3 text-right font-semibold">Monthly salary</th>
                      <th className="px-3 py-3 text-right font-semibold">Overtime</th>
                      <th className="px-3 py-3 text-right font-semibold">Salary due</th>
                      <th className="px-3 py-3 text-right font-semibold">Salary paid</th>
                      <th className="px-5 py-3 text-right font-semibold sm:px-7">Basis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.employees.map(employee => (
                      <tr key={employee.employeeId} className="border-b border-[#edf1ee] last:border-0 hover:bg-[#f8fbf9]">
                        <td className="px-5 py-3.5 sm:px-7">
                          <button
                            type="button"
                            onClick={() => onSelectEmployee(employee.employeeId)}
                            className="group inline-flex items-center gap-1.5 text-left text-sm font-semibold text-[#275744] hover:text-[#173e31] focus:outline-none focus:underline"
                          >
                            {employee.employeeName}
                            <ArrowUpRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100" />
                          </button>
                          {employeeRoles[employee.employeeId] && (
                            <p className="mt-1 text-xs font-medium text-[#668177]">
                              {employeeRoles[employee.employeeId]}
                            </p>
                          )}
                          {employee.notes && <p className="mt-1 max-w-52 truncate text-xs text-[#7b8982]" title={employee.notes}>{employee.notes}</p>}
                        </td>
                        <td className="px-3 py-3.5 text-right text-sm tabular-nums text-[#41584d]">{money(employee.monthlySalary)}</td>
                        <td className="px-3 py-3.5 text-right text-sm tabular-nums text-[#41584d]">{money(employee.overtime)}</td>
                        <td className="px-3 py-3.5 text-right text-sm font-semibold tabular-nums text-[#294c3d]">{money(employee.salaryDue)}</td>
                        <td className="px-3 py-3.5 text-right text-sm font-semibold tabular-nums text-[#245844]">{money(employee.salaryPaid)}</td>
                        <td className="px-5 py-3.5 text-right sm:px-7">
                          <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${employee.source === "assumed" ? "bg-[#f5f1e7] text-[#817047]" : "bg-[#eaf3ee] text-[#4d7667]"}`}>
                            {sourceLabel(employee.source)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {data.warnings.length > 0 && (
            <div className="border-t border-[#e8ded0] bg-[#fcfaf5] px-5 py-4 sm:px-7">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-[#876e42]">Review needed</p>
              <ul className="space-y-1 text-xs leading-5 text-[#75664b]">
                {data.warnings.map((warning, index) => <li key={`${index}-${warning}`}>{warning}</li>)}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
