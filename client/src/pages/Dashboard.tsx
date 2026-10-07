import React from "react";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowRight,
  Banknote,
  CalendarDays,
  Check,
  CircleDollarSign,
  Clock3,
  FileClock,
  House,
  Plus,
  UsersRound,
} from "lucide-react";
import { Link } from "wouter";
import { useTenant } from "../contexts/TenantContext";
import { apiRequest } from "../lib/queryClient";
import { useSalaryMonthSummary } from "../hooks/useSalaryPayment";
import type { DashboardOverview } from "@shared/dashboard";
import type { ExpenditureReport } from "@shared/household-expenses";
import { indiaToday } from "@shared/household-expenses";
import {
  formatIndiaDate,
  formatRupees,
  Metric,
  monthLabel,
  Panel,
  PanelSkeleton,
  QueryError,
  TextLink,
} from "../components/dashboard/DashboardPrimitives";

function getPeriods(today: string) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const previous = month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };
  return { current: { month, year }, previous };
}

function expenditureSalaryBasis(report: ExpenditureReport) {
  const reportWithBasis = report as ExpenditureReport & { basis?: string };
  return reportWithBasis.basis || report.salaryBasis || "Recorded paid-salary basis";
}

function DateStamp({ date }: { date: string }) {
  return <time dateTime={date} className="font-mono text-[11px] font-medium tabular-nums text-[#7b8177]">{formatIndiaDate(date, { year: undefined })}</time>;
}

export default function Dashboard() {
  const { tenantSlug, tenantPath } = useTenant();
  const today = indiaToday();
  const { current, previous } = useMemo(() => getPeriods(today), [today]);

  const overviewQuery = useQuery<DashboardOverview>({
    queryKey: ["dashboard-overview", tenantSlug, today],
    queryFn: () => apiRequest("/api/dashboard/overview"),
    staleTime: 0,
  });
  const salaryQuery = useSalaryMonthSummary(previous.month, previous.year);
  const householdQuery = useQuery<ExpenditureReport>({
    queryKey: ["household-expenses", tenantSlug, "report", current.month, current.year],
    queryFn: () => apiRequest(`/api/household-expenses/report?month=${current.month}&year=${current.year}`),
    staleTime: 0,
  });

  const attendanceHref = tenantPath("/attendance");
  const salaryHref = tenantPath(`/salary-structure?month=${previous.month}&year=${previous.year}`);
  const householdHref = tenantPath(`/household-expenses?month=${current.month}&year=${current.year}`);
  const leaveHref = tenantPath("/leave-status");
  const loansHref = tenantPath("/loans");

  return (
    <div className="min-h-[100dvh] bg-[#f3f2eb] px-4 pb-12 pt-7 text-[#1d332b] sm:px-6 sm:pt-10 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-7 flex flex-col justify-between gap-5 border-b border-[#d8d9ce] pb-6 sm:mb-8 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[#667962]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#c4714d]" />
              Household office
            </p>
            <h1 data-testid="text-page-title" className="font-serif text-[2.25rem] font-semibold leading-none tracking-[-0.06em] sm:text-5xl">Dashboard</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#687268]">A clear view of your people, payments, and the home’s day-to-day.</p>
          </div>
          <div className="flex items-center gap-3 self-start rounded-xl border border-[#d9dbd0] bg-[#fbfaf5] px-4 py-3 sm:self-auto">
            <CalendarDays className="h-4 w-4 text-[#617660]" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#858a7d]">Today · India</p>
              <p className="mt-0.5 text-sm font-semibold text-[#334c3d]">{formatIndiaDate(today)}</p>
            </div>
          </div>
        </header>

        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Panel eyebrow="Previous calendar month" title={`Salary · ${monthLabel(previous.month, previous.year)}`} detail="Due and recorded paid totals for the full month." action={<div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-[#e8eee5] text-[#476a53] sm:flex"><Banknote className="h-5 w-5" /></div>}>
            {salaryQuery.isLoading ? <PanelSkeleton lines={2} /> : salaryQuery.isError ? (
              <QueryError message="Salary summary isn’t available." retry={() => salaryQuery.refetch()} busy={salaryQuery.isFetching} />
            ) : salaryQuery.data ? (
              <>
                 <div className="grid grid-cols-1 gap-4 px-5 py-6 sm:grid-cols-2 sm:px-6">
                  <Metric label="Salary due" value={formatRupees(salaryQuery.data.salaryDueTotal)} caption={`${salaryQuery.data.employeeCount} employee${salaryQuery.data.employeeCount === 1 ? "" : "s"} in summary`} />
                   <Metric label="Salary paid" value={formatRupees(salaryQuery.data.salaryPaidTotal)} tone="green" caption="Paid defaults to due unless adjusted on Salaries; assumed amounts are not confirmation of payment." />
                </div>
                <div className="border-t border-[#e9e8df] px-5 py-2.5 sm:px-6"><TextLink href={salaryHref} className="px-0">Open salary details</TextLink></div>
              </>
            ) : <div className="px-5 py-6 text-sm text-[#777d72]">No salary summary is available for this month.</div>}
          </Panel>

           <Panel eyebrow="Current calendar month" title={`Household spending · ${monthLabel(current.month, current.year)}`} detail={`Month to date, through ${formatIndiaDate(householdQuery.data?.period?.end || today)}. Household spending + Salary Paid + other expenses; loans and advances stay separate.`} action={<div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-[#f5e9df] text-[#a65f40] sm:flex"><House className="h-5 w-5" /></div>}>
            {householdQuery.isLoading ? <PanelSkeleton lines={2} /> : householdQuery.isError ? (
              <QueryError message="Household report isn’t available." retry={() => householdQuery.refetch()} busy={householdQuery.isFetching} />
            ) : householdQuery.data ? (
              <>
                 <div className="grid grid-cols-1 gap-x-4 gap-y-6 px-5 py-6 sm:grid-cols-2 sm:px-6">
                  <Metric label="Household expenses" value={formatRupees(householdQuery.data.householdTotal)} tone="rust" />
                  <Metric label="Salary in report" value={formatRupees(householdQuery.data.salaryTotal)} caption={expenditureSalaryBasis(householdQuery.data)} />
                  <Metric label="Other expenses" value={formatRupees(householdQuery.data.otherExpensesTotal)} />
                  <Metric label="Total expenditure" value={formatRupees(householdQuery.data.totalExpenditure)} tone="green" />
                </div>
                <div className="mx-5 mb-5 grid grid-cols-2 gap-3 rounded-xl bg-[#f5f4ed] px-3.5 py-3 sm:mx-6 sm:px-4">
                  <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#828579]">Loans issued this month</p><p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#48594a]">{formatRupees(householdQuery.data.loansTotal)}</p></div>
                  <div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#828579]">Advances issued</p><p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#48594a]">{formatRupees(householdQuery.data.advancesTotal)}</p></div>
                  <p className="col-span-2 text-[10px] leading-4 text-[#85887d]">Current-period disbursements; separate from outstanding balances below.</p>
                </div>
                {householdQuery.data.warnings.length > 0 && <div className="mx-5 mb-4 rounded-lg bg-[#f7f2e7] px-3.5 py-3 text-xs leading-5 text-[#806b43] sm:mx-6">{householdQuery.data.warnings[0]}</div>}
                <div className="border-t border-[#e9e8df] px-5 py-2.5 sm:px-6"><TextLink href={householdHref} className="px-0">Open household report</TextLink></div>
              </>
            ) : <div className="px-5 py-6 text-sm text-[#777d72]">No household report is available for this month.</div>}
          </Panel>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.08fr_0.92fr]">
          <Panel eyebrow="People · today" title="Staff & attendance" detail="Approved leave and clock-in records for today.">
            {overviewQuery.isLoading ? <PanelSkeleton lines={3} /> : overviewQuery.isError ? (
              <QueryError message="Staff and attendance aren’t available." retry={() => overviewQuery.refetch()} busy={overviewQuery.isFetching} />
            ) : overviewQuery.data ? (
              <>
                <div className="grid grid-cols-2 gap-x-5 gap-y-6 px-5 py-6 sm:grid-cols-4 sm:px-6">
                  <Metric label="Active staff" value={overviewQuery.data.staff.active} caption={`${overviewQuery.data.staff.total} total`} />
                  <Metric label="On leave today" value={overviewQuery.data.staff.onLeave.length} tone="amber" />
                  <Metric label="Clocked in" value={overviewQuery.data.attendance.clockedInEmployees} caption={`${overviewQuery.data.attendance.recordCount} attendance records`} tone="green" />
                  <Metric label="Pending records" value={overviewQuery.data.attendance.pendingRecords} tone={overviewQuery.data.attendance.pendingRecords ? "rust" : "plain"} />
                </div>
                <div className="flex flex-wrap gap-2 border-t border-[#e9e8df] px-5 py-3 sm:px-6">
                  <TextLink href={attendanceHref} className="pl-0"><Clock3 className="h-4 w-4" />Attendance records</TextLink>
                  <TextLink href={leaveHref}><CalendarDays className="h-4 w-4" />Leave records</TextLink>
                  <TextLink href={tenantPath("/employees")}><UsersRound className="h-4 w-4" />Staff list</TextLink>
                </div>
                <div className="border-t border-[#e9e8df] px-5 py-4 sm:px-6">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[#727d70]">On leave today</h3>
                    <span className="font-mono text-[10px] text-[#8b8e82]">{formatIndiaDate(today)}</span>
                  </div>
                  {overviewQuery.data.staff.onLeave.length ? (
                    <ul className="divide-y divide-[#eeede6]">
                      {overviewQuery.data.staff.onLeave.map((person) => (
                        <li key={person.employeeId} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <Link href={tenantPath(`/employees/${encodeURIComponent(person.employeeId)}`)} className="truncate text-sm font-semibold text-[#294537] hover:underline">{person.name}</Link>
                            <p className="mt-0.5 text-xs text-[#7e8378]">{person.jobRole || "Staff"} · {person.leaveType}</p>
                          </div>
                          <span className="shrink-0 text-right text-[11px] leading-4 text-[#798075]">{formatIndiaDate(person.startDate, { year: undefined })}<br />to {formatIndiaDate(person.endDate, { year: undefined })}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="rounded-lg bg-[#f3f5ef] px-3.5 py-3 text-sm text-[#687768]">No approved leave for today.</p>}
                </div>
              </>
            ) : null}
          </Panel>

          <Panel eyebrow="Leave records" title="Latest leave start dates" detail="Most recent start dates, regardless of status." action={<div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-[#f4eddb] text-[#94713a] sm:flex"><FileClock className="h-5 w-5" /></div>}>
            {overviewQuery.isLoading ? <PanelSkeleton lines={4} /> : overviewQuery.isError ? (
              <QueryError message="Recent leave records aren’t available." retry={() => overviewQuery.refetch()} busy={overviewQuery.isFetching} />
            ) : overviewQuery.data ? (
              <>
                {overviewQuery.data.staff.recentLeave.length ? (
                  <ul className="divide-y divide-[#eeede6] px-5 sm:px-6">
                    {overviewQuery.data.staff.recentLeave.map((leave) => (
                      <li key={leave.id} className="flex items-center justify-between gap-3 py-4">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f3f1e7] text-[#817448]"><CalendarDays className="h-4 w-4" /></div>
                          <div className="min-w-0">
                            <Link href={tenantPath(`/employees/${encodeURIComponent(leave.employeeId)}`)} className="block truncate text-sm font-semibold text-[#294537] hover:underline">{leave.name}</Link>
                            <p className="mt-1 truncate text-xs text-[#7e8378]">{leave.jobRole || "Staff"} · {leave.leaveType}</p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <DateStamp date={leave.startDate} />
                          <p className="mt-1 text-[10px] font-semibold capitalize text-[#808478]">{leave.status.replace(/[_-]/g, " ")}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : <div className="px-5 py-8 text-center text-sm text-[#777d72] sm:px-6">No recent leave records.</div>}
                <div className="border-t border-[#e9e8df] px-5 py-2.5 sm:px-6"><TextLink href={leaveHref} className="px-0">Open leave records</TextLink></div>
              </>
            ) : null}
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_0.72fr]">
          <Panel eyebrow="Staff balances" title="Outstanding loans & advances" detail="Positive balances across all accounts, including inactive staff. Not included in expenditure.">
            {overviewQuery.isLoading ? <PanelSkeleton lines={3} /> : overviewQuery.isError ? (
              <QueryError message="Outstanding balances aren’t available." retry={() => overviewQuery.refetch()} busy={overviewQuery.isFetching} />
            ) : overviewQuery.data ? (
              <>
                <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-5 sm:px-6">
                  <Metric label="Outstanding total" value={formatRupees(overviewQuery.data.loans.outstandingTotal)} tone="rust" />
                  <p className="mb-0.5 text-xs text-[#7a8075]">{overviewQuery.data.loans.accountsWithBalance} account{overviewQuery.data.loans.accountsWithBalance === 1 ? "" : "s"} with a balance</p>
                </div>
                {overviewQuery.data.loans.topBalances.length > 0 && (
                  <ul className="divide-y divide-[#eeede6] border-t border-[#e9e8df] px-5 sm:px-6">
                    {overviewQuery.data.loans.topBalances.map((account) => (
                      <li key={account.employeeId} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <Link href={tenantPath(`/employees/${encodeURIComponent(account.employeeId)}`)} className="truncate text-sm font-semibold text-[#294537] hover:underline">{account.name}</Link>
                          <p className="mt-0.5 text-xs text-[#7e8378]">{account.jobRole || "Staff"}</p>
                        </div>
                         <Link href={tenantPath(`/loans?employeeId=${encodeURIComponent(account.employeeId)}`)} className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#9a563e] hover:underline">{formatRupees(account.balance)}</Link>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="border-t border-[#e9e8df] px-5 py-2.5 sm:px-6"><TextLink href={loansHref} className="px-0">Open loans & advances</TextLink></div>
              </>
            ) : null}
          </Panel>

          <Panel eyebrow="Jump back in" title="Quick actions" detail="Common tasks, one click away.">
            <div className="space-y-2 px-5 py-5 sm:px-6">
              <Link href={tenantPath("/employees/new")} data-testid="button-add-employee" className="group flex min-h-[58px] items-center gap-3 rounded-xl bg-[#244c3a] px-4 py-3 text-[#fbfaf5] transition-colors hover:bg-[#1c3f30]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Plus className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-semibold">Add employee</span><span className="block text-xs text-[#d4dfd4]">Create a staff profile</span></span>
                <ArrowRight className="h-4 w-4 text-[#bdceb9] transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href={leaveHref} data-testid="button-add-leave-request" className="group flex min-h-[58px] items-center gap-3 rounded-xl border border-[#e2e3d9] bg-[#fbfaf5] px-4 py-3 transition-colors hover:bg-[#f2f3eb]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f2e9d7] text-[#876b39]"><CalendarDays className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-semibold text-[#294537]">Manage leave</span><span className="block text-xs text-[#7d8277]">Review leave records</span></span>
                <ArrowRight className="h-4 w-4 text-[#8b9085] transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href={salaryHref} className="group flex min-h-[58px] items-center gap-3 rounded-xl border border-[#e2e3d9] bg-[#fbfaf5] px-4 py-3 transition-colors hover:bg-[#f2f3eb]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e6eee4] text-[#486a50]"><CircleDollarSign className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-semibold text-[#294537]">Open salaries</span><span className="block text-xs text-[#7d8277]">{monthLabel(previous.month, previous.year)} · due & paid</span></span>
                <ArrowRight className="h-4 w-4 text-[#8b9085] transition-transform group-hover:translate-x-1" />
              </Link>
              <Link href={householdHref} className="group flex min-h-[58px] items-center gap-3 rounded-xl border border-[#e2e3d9] bg-[#fbfaf5] px-4 py-3 transition-colors hover:bg-[#f2f3eb]">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f5e9df] text-[#a65f40]"><ArrowDownLeft className="h-4 w-4" /></span>
                <span className="flex-1"><span className="block text-sm font-semibold text-[#294537]">Open household & add expense</span><span className="block text-xs text-[#7d8277]">{monthLabel(current.month, current.year)} · open report, then choose Add expense</span></span>
                <ArrowRight className="h-4 w-4 text-[#8b9085] transition-transform group-hover:translate-x-1" />
              </Link>
              <div className="flex items-center gap-2 px-1 pt-2 text-[11px] text-[#83877b]"><Check className="h-3.5 w-3.5 text-[#68836a]" />Reports use the calendar-month dates shown above.</div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}