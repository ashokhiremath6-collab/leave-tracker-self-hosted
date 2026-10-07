import React from "react";
import { AlertCircle, ArrowUpRight, CircleHelp, RotateCw, UsersRound } from "lucide-react";
import type { LoansSummaryData } from "@shared/loans-summary";

type Props = {
  data?: LoansSummaryData;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  onSelectEmployee: (id: string) => void;
  selectedEmployeeId: string;
};

function money(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(value);
  if (!match) {
    const parsed = Number(value);
    return Number.isFinite(parsed)
      ? `₹${new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(parsed)}`
      : `₹${value}`;
  }
  const [, sign, whole, rawFraction = ""] = match;
  const fraction = rawFraction.padEnd(2, "0").slice(0, 2);
  return `₹${sign}${BigInt(whole).toLocaleString("en-IN")}.${fraction}`;
}

export function LoansSummary({
  data,
  isLoading,
  isError,
  isFetching,
  onRetry,
  onSelectEmployee,
  selectedEmployeeId,
}: Props) {
  const rows = data
    ? [...data.rows].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }))
    : [];

  return (
    <section
      aria-labelledby="loans-summary-heading"
      className="mb-6 overflow-hidden rounded-2xl border border-[#c9ded7] bg-[#fbfdfb] shadow-[0_12px_32px_rgba(22,68,56,0.08)]"
    >
      <div className="relative overflow-hidden border-b border-[#dce9e3] bg-[#eaf3ee] px-5 py-5 sm:px-7">
        <div className="pointer-events-none absolute -right-8 -top-16 h-48 w-48 rounded-full border border-[#c1d9ce] opacity-70" />
        <div className="pointer-events-none absolute -right-1 top-2 h-32 w-32 rounded-full border border-[#c1d9ce] opacity-60" />
        <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#447666]">
              <UsersRound size={14} aria-hidden="true" /> Organisation overview
            </p>
            <h2 id="loans-summary-heading" className="text-xl font-semibold tracking-tight text-[#153e33] sm:text-2xl">
              Loans &amp; advances
            </h2>
            <p className="mt-1 text-sm text-[#58766c]">
              Employee-by-employee account balances, including inactive employees.
            </p>
          </div>
          {isFetching && data && !isError && (
            <span role="status" className="inline-flex items-center gap-2 self-start rounded-full bg-[#fbfdfb]/80 px-3 py-1.5 text-xs font-semibold text-[#527568] sm:self-auto">
              <RotateCw size={13} className="animate-spin" aria-hidden="true" /> Updating
            </span>
          )}
        </div>
      </div>

      {isLoading && !data && !isError && (
        <div aria-label="Loading loan summary" className="space-y-4 p-5 sm:p-7">
          <div className="h-24 animate-pulse rounded-xl bg-[#edf3ef]" />
          <div className="h-12 animate-pulse rounded-xl bg-[#edf3ef]" />
          <div className="h-16 animate-pulse rounded-xl bg-[#edf3ef]" />
          <span className="sr-only">Loading employee loan accounts…</span>
        </div>
      )}

      {isError && (
        <div role="alert" className="m-5 flex flex-col items-start gap-3 rounded-xl border border-[#e8c9bc] bg-[#fff7f3] p-4 text-sm text-[#814a36] sm:m-7 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2">
            <AlertCircle size={17} aria-hidden="true" />
            Could not load the organisation loan summary. No totals or account statuses are shown.
          </span>
          <button
            type="button"
            onClick={onRetry}
            disabled={isFetching}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d5a997] px-3 font-semibold transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9b6049] focus-visible:ring-offset-2"
          >
            <RotateCw size={14} aria-hidden="true" /> Retry
          </button>
        </div>
      )}

      {data && !isError && (
        <>
          <div className="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(13rem,0.62fr)] sm:p-7">
            <div className="rounded-xl border border-[#e0eae5] bg-white px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#668177]">Accounts</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#214c3f]">
                {data.accountCount.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-xl border border-[#b9d4c8] bg-[#eaf3ee] px-4 py-4">
              <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#4d7667]">Outstanding total</p>
              <p className="mt-2 text-xl font-semibold tabular-nums tracking-tight text-[#173f33]">{money(data.outstandingTotal)}</p>
            </div>
          </div>

          <div className="mx-5 mb-5 flex items-start gap-2 rounded-xl bg-[#f2f4ed] px-4 py-3 text-xs leading-5 text-[#5e6d58] sm:mx-7 sm:mb-7">
            <CircleHelp size={15} className="mt-0.5 shrink-0 text-[#547761]" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-[#405a46]">Balance note:</strong> outstanding sums positive balances only; a credit on one account does not offset another employee’s debt. These combined loan and advance balances are not Salary Paid.
            </span>
          </div>

          <div className="border-t border-[#dce9e3]">
            <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-7">
              <div>
                <h3 className="font-semibold text-[#1c4438]">Employee account summary</h3>
                <p className="mt-0.5 text-xs text-[#71877e]">View an employee’s existing account details.</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#eaf3ee] px-3 py-1.5 text-xs font-semibold text-[#376555]">
                <UsersRound size={14} aria-hidden="true" /> {rows.length} {rows.length === 1 ? "employee" : "employees"}
              </span>
            </div>

            {rows.length === 0 ? (
              <div className="mx-5 mb-6 flex flex-col items-center rounded-xl border border-dashed border-[#cbdcd3] bg-[#f7faf8] px-5 py-8 text-center sm:mx-7">
                <UsersRound size={22} className="mb-2 text-[#759387]" aria-hidden="true" />
                <p className="font-medium text-[#35584b]">No employees to show</p>
                <p className="mt-1 text-sm text-[#778a81]">There are no employee records in this organisation.</p>
              </div>
            ) : (
              <div className="overflow-x-auto" role="region" aria-label="Employee loan account summary" tabIndex={0}>
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-y border-[#e1ebe6] bg-[#f5f8f6] text-[10px] font-bold uppercase tracking-[0.12em] text-[#75877e]">
                      <th scope="col" className="px-5 py-3 font-semibold sm:px-7">Employee</th>
                      <th scope="col" className="px-3 py-3 text-right font-semibold">Opening balance</th>
                      <th scope="col" className="px-3 py-3 text-right font-semibold">Monthly deduction (set)</th>
                      <th scope="col" className="px-3 py-3 text-right font-semibold">Current balance</th>
                      <th scope="col" className="px-5 py-3 text-right font-semibold sm:px-7">Account</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(employee => {
                      const selected = employee.employeeId === selectedEmployeeId;
                      return (
                        <tr
                          key={employee.employeeId}
                          className={`border-b border-[#edf1ee] last:border-0 transition-colors hover:bg-[#f8fbf9] ${selected ? "bg-[#edf5f0]" : ""}`}
                        >
                          <td className="px-5 py-3.5 sm:px-7">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                aria-pressed={selected}
                                aria-label={`View loan account for ${employee.name}${employee.active ? "" : ", inactive employee"}`}
                                onClick={() => onSelectEmployee(employee.employeeId)}
                                className={`group inline-flex min-h-8 items-center gap-1.5 rounded-md text-left text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#397461] focus-visible:ring-offset-2 ${selected ? "text-[#173e31]" : "text-[#275744] hover:text-[#173e31]"}`}
                              >
                                {employee.name}
                                <ArrowUpRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
                              </button>
                              {!employee.active && (
                                <span className="inline-flex rounded-full bg-[#f3eee5] px-2 py-0.5 text-[10px] font-semibold text-[#796745]">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs font-medium text-[#668177]">{employee.jobRole || "Role not set"}</p>
                          </td>
                          <td className="px-3 py-3.5 text-right text-sm tabular-nums text-[#41584d]">
                            {employee.account ? money(employee.account.openingBalance) : "—"}
                          </td>
                          <td className="px-3 py-3.5 text-right text-sm tabular-nums text-[#41584d]">
                            {employee.account ? money(employee.account.monthlyDeduction) : "—"}
                          </td>
                          <td className="px-3 py-3.5 text-right text-sm font-semibold tabular-nums text-[#294c3d]">
                            {employee.account ? money(employee.account.currentBalance) : "—"}
                          </td>
                          <td className="px-5 py-3.5 text-right sm:px-7">
                            <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-semibold ${employee.account ? "bg-[#eaf3ee] text-[#4d7667]" : "bg-[#f2f4ed] text-[#697663]"}`}>
                              {employee.account ? "Account on file" : "No account"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
