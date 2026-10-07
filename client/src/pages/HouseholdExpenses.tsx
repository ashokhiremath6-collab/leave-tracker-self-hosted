import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronRight, CircleDollarSign, ClipboardList, LoaderCircle, MoreVertical, Pencil, Plus, Settings2, Trash2, Wallet, X } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useTenant } from "../contexts/TenantContext";
import { useHouseholdExpenses } from "../hooks/useHouseholdExpenses";
import { indiaToday, categoryAvailable, expenseItemAmount, type CategoryBreakdown, type ExpenseInput, type HouseholdCategory, type HouseholdExpense, type ExpenditureReport } from "@shared/household-expenses";
import { ExpenseForm } from "../components/household/ExpenseForm";
import { HouseholdReturnBar, householdDetailPath, householdSalaryPath } from "../components/household/HouseholdReturnBar";
import { CategoryActions } from "../components/household/CategoryActions";
import { VendorManager } from "../components/household/VendorManager";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function formatMoney(value: string | number) {
  const text = typeof value === "number" ? value.toFixed(2) : value;
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return `₹${text}`;
  const whole = BigInt(match[2]).toLocaleString("en-IN");
  return `₹${match[1]}${whole}.${(match[3] || "").padEnd(2, "0")}`;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(date).replace(/ /g, "-");
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function ExpenseActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="relative">
    <button type="button" aria-label="Expense actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700"><MoreVertical size={19} /></button>
    {open && <div role="menu" className="absolute right-0 z-20 mt-1 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
      <button role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil size={15} /> Edit</button>
      <button role="menuitem" onClick={() => { setOpen(false); onDelete(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-rose-700 hover:bg-rose-50"><Trash2 size={15} /> Delete</button>
    </div>}
  </div>;
}

function ConfirmDialog({ title, children, confirmLabel, busy, onConfirm, onClose, danger = false }: { title: string; children: React.ReactNode; confirmLabel: string; busy?: boolean; onConfirm: () => void; onClose: () => void; danger?: boolean }) {
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-[#fffefa] p-6 shadow-2xl sm:rounded-2xl">
      <div className="mb-4 flex items-start justify-between gap-4"><div><h2 id="confirm-title" className="text-lg font-semibold text-slate-900">{title}</h2><div className="mt-2 text-sm leading-6 text-slate-600">{children}</div></div>
        <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
        <button type="button" onClick={onConfirm} disabled={busy} className={`min-h-11 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-60 ${danger ? "bg-rose-700 hover:bg-rose-800" : "bg-teal-800 hover:bg-teal-900"}`}>{busy ? "Saving…" : confirmLabel}</button></div>
    </section>
  </div>;
}

function ExpenseRows({ entries, categories, onEdit, onDelete }: { entries: HouseholdExpense[]; categories: HouseholdCategory[]; onEdit: (entry: HouseholdExpense) => void; onDelete: (entry: HouseholdExpense) => void }) {
  if (!entries.length) return <p className="px-4 py-5 text-sm text-slate-500">No expenses recorded in this category yet.</p>;
  return <div className="divide-y divide-slate-100">{entries.map(entry => {
    const category = categories.find(item => item.id === entry.categoryId)?.name;
    const subcategory = entry.subcategoryId ? categories.find(item => item.id === entry.subcategoryId)?.name : null;
    const leaf = entry.subsubcategoryId ? categories.find(item => item.id === entry.subsubcategoryId)?.name : null;
    return <article key={entry.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5"><p className="truncate font-medium text-slate-800">{entry.description}</p><time className="shrink-0 text-xs text-slate-500">{formatDate(entry.expenseDate)}</time></div>
        <p className="mt-1 text-xs text-slate-500">{[category, subcategory, leaf].filter(Boolean).join(" / ")}{entry.vendor ? ` · ${entry.vendor}` : ""}{!entry.items?.length && entry.quantity ? ` · ${entry.quantity}${entry.unit ? ` ${entry.unit}` : ""}` : ""}</p>
        {!!entry.items?.length && <ul aria-label="Items in this expense" className="mt-2 space-y-1.5 text-xs text-slate-700">
          {entry.items.map((item, index) => {
            let lineAmount: string | null = null;
            if (item.rate != null) {
              try { lineAmount = expenseItemAmount({ quantity: item.quantity, rate: item.rate }); } catch { lineAmount = null; }
            }
            return <li key={`${entry.id}-item-${index}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="min-w-0 break-words font-medium">{item.name}</span>
              {item.rate == null
                ? <span className="text-slate-500">{item.quantity}{item.unit ? ` ${item.unit}` : ""}</span>
                : <span className="text-slate-500">{item.quantity}{item.unit ? ` ${item.unit}` : ""} × {formatMoney(item.rate)}{lineAmount === null ? " = —" : ` = ${formatMoney(lineAmount)}`}</span>}
            </li>;
          })}
        </ul>}
        {entry.paymentMethod && <p className="mt-1 text-xs text-slate-500">Paid by {entry.paymentMethod}</p>}
        {entry.notes && <p className="mt-1 break-words text-xs text-slate-600">{entry.notes}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1"><span className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">{formatMoney(entry.amount)}</span><ExpenseActions onEdit={() => onEdit(entry)} onDelete={() => onDelete(entry)} /></div>
    </article>;
  })}</div>;
}

function BreakdownNode({ node, depth, categories, onEdit, onDelete }: { node: CategoryBreakdown; depth: number; categories: HouseholdCategory[]; onEdit: (entry: HouseholdExpense) => void; onDelete: (entry: HouseholdExpense) => void }) {
  const [expanded, setExpanded] = useState(depth === 0);
  const hasContents = node.children.length > 0 || node.entries.length > 0;
  return <section className={`${depth === 0 ? "border-t border-slate-200" : "border-t border-slate-100"}`}>
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="flex min-h-14 w-full items-center gap-2 px-3 text-left hover:bg-[#f8f8f2] sm:px-4" style={{ paddingLeft: `${12 + depth * 17}px` }}>
      {hasContents ? (expanded ? <ChevronDown size={16} className="shrink-0 text-slate-500" /> : <ChevronRight size={16} className="shrink-0 text-slate-500" />) : <span className="w-4" />}
      <span className={`min-w-0 flex-1 truncate ${depth === 0 ? "font-semibold text-slate-800" : "text-sm text-slate-700"}`}>{node.name}{node.archived && <span className="ml-2 text-[10px] font-medium uppercase tracking-wide text-amber-700">Archived</span>}</span>
      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-slate-800">{formatMoney(node.total)}</span>
    </button>
    {expanded && <>{node.entries.length > 0 && <ExpenseRows entries={node.entries} categories={categories} onEdit={onEdit} onDelete={onDelete} />}
      {node.children.map(child => <BreakdownNode key={child.id} node={child} depth={depth + 1} categories={categories} onEdit={onEdit} onDelete={onDelete} />)}
    </>}
  </section>;
}

function RecordLink({ record, tenantPath, period }: { record: ExpenditureReport["salaryRecords"][number]; tenantPath: (path: string) => string; period: { month: number; year: number } }) {
  const href = tenantPath(householdSalaryPath(record, period));
  const source = record.source === "assumed" ? "Assumed equal to due" : record.source === "saved" ? "Saved adjustment" : "Existing recorded payment";
  return <Link href={href} className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-700">
    <span className="min-w-0"><span className="block truncate font-medium text-slate-800">{record.employeeName}</span><span className="block text-xs text-slate-500">{record.date ? `${formatDate(record.date)} · ` : ""}{source}</span></span><span className="shrink-0 font-semibold tabular-nums text-slate-800">{formatMoney(record.amount)}</span>
  </Link>;
}

function ReportContents({ mode }: { mode: "current" | "history" | "categories" }) {
  const { tenantPath } = useTenant();
  const today = indiaToday();
  const defaultDate = today.split("-");
  const [period, setPeriod] = useState({ month: Number(defaultDate[1]), year: Number(defaultDate[0]) });
  const isHistory = mode === "history";
  const { categories, vendors, report, saveExpense, deleteExpense, saveCategory, deleteCategory, saveVendor } = useHouseholdExpenses(period.month, period.year);
  const [entryToEdit, setEntryToEdit] = useState<HouseholdExpense | null>(null);
  const [expenseDialog, setExpenseDialog] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HouseholdExpense | null>(null);
  const [expandedSalary, setExpandedSalary] = useState(false);
  const categoryList = categories.data || [];
  const reportData = report.data;
  const busy = saveExpense.isPending || deleteExpense.isPending;
  const periodLabel = `${monthNames[period.month - 1]} ${period.year}`;
  const validYears = useMemo(() => {
    const currentYear = Number(defaultDate[0]);
    return Array.from({ length: currentYear - 1899 }, (_, i) => currentYear - i);
  }, [defaultDate[0]]);

  const openCreate = () => { setEntryToEdit(null); setExpenseDialog(true); };
  const openEdit = (entry: HouseholdExpense) => { setEntryToEdit(entry); setExpenseDialog(true); };
  const saveEntry = (values: ExpenseInput) => saveExpense.mutate({ id: entryToEdit?.id, values }, { onSuccess: () => { setExpenseDialog(false); setEntryToEdit(null); } });

  if (mode === "categories") return <CategoryManager categories={categoryList} loading={categories.isLoading} error={categories.error} mutation={saveCategory} deleteMutation={deleteCategory} onRetry={() => categories.refetch()} vendors={vendors.data || []} vendorsLoading={vendors.isLoading} vendorsError={vendors.error} vendorsMutation={saveVendor} onRetryVendors={() => vendors.refetch()} />;

  const reportError = report.error || categories.error;
  return <div className="mx-auto max-w-5xl px-4 pb-12 pt-5 sm:px-6 lg:px-8">
    {isHistory && <HouseholdReturnBar href={tenantPath("/household-expenses")} />}
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-800"><span className="h-px w-6 bg-teal-700" />Household ledger</p>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">{isHistory ? "Expense history" : "Household expenses"}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{isHistory ? "Review a complete month at a time, including months with no entries." : "A private record of household spending, with salary paid accounted for separately."}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href={tenantPath("/household-expenses")} className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${!isHistory ? "bg-teal-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>This month</Link>
        <Link href={tenantPath("/household-expenses/history")} className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${isHistory ? "bg-teal-900 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>History</Link>
        <Link href={tenantPath("/household-expenses/categories")} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"><Settings2 size={16} /> Categories &amp; vendors</Link>
        <Link href={tenantPath(`/salary-structure?month=${period.month}&year=${period.year}&from=household-expenses`)} className="flex min-h-11 items-center rounded-lg border border-teal-300 bg-white px-3 text-sm font-medium text-teal-950 hover:bg-teal-50">Manage salaries</Link>
      </div>
    </header>

    <div className="mb-5 flex flex-col gap-3 rounded-xl border border-[#d9ded5] bg-[#f4f4ed] p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><CalendarDays size={17} className="text-teal-800" /> Reporting period</div>
      {isHistory ? <div className="flex gap-2">
        <label className="sr-only" htmlFor="period-month">Month</label><select id="period-month" value={period.month} onChange={e => setPeriod(p => ({ ...p, month: Number(e.target.value) }))} className="min-h-11 min-w-36 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:ring-2 focus:ring-teal-700">
          {monthNames.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select>
        <label className="sr-only" htmlFor="period-year">Year</label><select id="period-year" value={period.year} onChange={e => setPeriod(p => ({ ...p, year: Number(e.target.value) }))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:ring-2 focus:ring-teal-700">{validYears.map(year => <option key={year} value={year}>{year}</option>)}</select>
      </div> : <p className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700">{monthNames[period.month - 1]} {period.year} · through today</p>}
    </div>
    {reportError && <div role="alert" className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"><div><p className="font-semibold">We could not load this report.</p><p className="mt-1">{errorMessage(reportError)}</p></div><button type="button" onClick={() => { report.refetch(); categories.refetch(); }} className="min-h-10 rounded-lg border border-rose-300 px-3 font-medium hover:bg-rose-100">Retry</button></div>}
    {report.isLoading && <div aria-label="Loading report" className="space-y-3"><div className="h-32 animate-pulse rounded-2xl bg-[#e4e8df]" /><div className="h-20 animate-pulse rounded-xl bg-[#e4e8df]" /><div className="h-48 animate-pulse rounded-xl bg-[#e4e8df]" /></div>}
    {!report.isLoading && !reportError && reportData && <ReportView report={reportData} categories={categoryList} periodLabel={periodLabel} onCreate={openCreate} onEdit={openEdit} onDelete={setDeleteTarget} tenantPath={tenantPath} expandedSalary={expandedSalary} setExpandedSalary={setExpandedSalary} />}

    {expenseDialog && <ExpenseForm categories={categoryList} vendors={vendors.data || []} vendorLoading={vendors.isFetching} vendorError={vendors.error} onRetryVendors={() => vendors.refetch()} initial={entryToEdit} saving={saveExpense.isPending} apiError={saveExpense.error ? errorMessage(saveExpense.error) : null} onCancel={() => { setExpenseDialog(false); setEntryToEdit(null); saveExpense.reset(); }} onSubmit={saveEntry} />}
    {deleteTarget && <ConfirmDialog title="Delete this expense?" confirmLabel="Delete expense" danger busy={deleteExpense.isPending} onClose={() => { setDeleteTarget(null); deleteExpense.reset(); }} onConfirm={() => deleteExpense.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}><p><strong>{deleteTarget.description}</strong> · {formatMoney(deleteTarget.amount)}. This entry will be permanently removed.</p>{deleteExpense.error && <p className="mt-2 text-rose-700">{errorMessage(deleteExpense.error)}</p>}</ConfirmDialog>}
    {!report.isLoading && !reportError && !reportData && <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">The report is unavailable. <button onClick={() => report.refetch()} className="ml-2 underline">Try again</button></div>}
    <button type="button" onClick={openCreate} className="fixed bottom-5 right-4 z-30 flex min-h-14 items-center gap-2 rounded-full bg-teal-900 px-5 text-sm font-semibold text-white shadow-lg transition hover:bg-teal-950 focus:outline-none focus:ring-4 focus:ring-teal-700/30 sm:bottom-8 sm:right-8"><Plus size={19} /> Add expense</button>
    {busy && <span className="sr-only" role="status">Saving expense changes</span>}
  </div>;
}

function ReportView({ report, categories, periodLabel, onCreate, onEdit, onDelete, tenantPath, expandedSalary, setExpandedSalary }: { report: ExpenditureReport; categories: HouseholdCategory[]; periodLabel: string; onCreate: () => void; onEdit: (entry: HouseholdExpense) => void; onDelete: (entry: HouseholdExpense) => void; tenantPath: (path: string) => string; expandedSalary: boolean; setExpandedSalary: (value: boolean) => void }) {
  const household = formatMoney(report.householdTotal);
  const salary = formatMoney(report.salaryTotal);
  const other = formatMoney(report.otherExpensesTotal);
  const total = formatMoney(report.totalExpenditure);
  return <>
    <section className="mb-5 overflow-hidden rounded-2xl border border-[#173f3a] bg-[#173f3a] text-[#f8f6ec] shadow-sm">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#c5d7c8]">{periodLabel}{report.period.isCurrentMonth ? " · month to date" : ""}</p><p className="mt-1 text-xs text-[#d8e4d7]">{formatDate(report.period.start)} – {formatDate(report.period.end)} · INR</p><p className="mt-3 text-sm text-[#d8e4d7]">Total Expenditure</p><p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{total}</p></div>
        <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:min-w-[330px]">
          <div><p className="text-xs text-[#c5d7c8]">Household spending</p><p className="mt-1 font-semibold tabular-nums">{household}</p></div>
          <div><p className="text-xs text-[#c5d7c8]">Salary paid</p><p className="mt-1 font-semibold tabular-nums">{salary}</p></div>
          <div className="col-span-2 border-t border-white/20 pt-2"><p className="text-xs text-[#c5d7c8]">Other expenses</p><p className="mt-1 font-semibold tabular-nums">{other}</p><p className="mt-1 text-xs text-[#c5d7c8]">No other separately recorded cash expense type in the existing app.</p></div>
        </div>
      </div>
      <div className="border-t border-white/15 bg-[#123631] px-5 py-3 text-xs leading-5 text-[#d8e4d7]">Total Expenditure = household spending + recorded salary paid + other expenses.</div>
    </section>
    <div className="mb-5 rounded-xl border border-teal-200 bg-[#edf4ef] p-4">
      <div className="flex items-start gap-3"><CircleDollarSign size={19} className="mt-0.5 shrink-0 text-teal-800" /><div><h2 className="text-sm font-semibold text-slate-900">Salary — from the Salary page</h2><p className="mt-1 text-sm leading-6 text-slate-700">Salary Paid defaults to Salary Due unless an existing payment or an adjustment on the Salary page overrides it. Default amounts are assumed, not confirmation of cash paid.</p></div></div>
    <div className="mt-3 border-t border-teal-200 pt-2">
        <button type="button" onClick={() => setExpandedSalary(!expandedSalary)} aria-expanded={expandedSalary} className="flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold text-teal-950"><span>Salary payment records ({report.salaryRecords.length})</span>{expandedSalary ? <ChevronDown size={17} /> : <ChevronRight size={17} />}</button>
        {expandedSalary && <div className="divide-y divide-teal-100">{report.salaryRecords.map(record => <RecordLink key={record.id || record.employeeId} record={record} tenantPath={tenantPath} period={report.period} />)}</div>}
      </div>
    </div>
    {report.warnings.length > 0 && <section aria-label="Report warnings" className="mb-5 rounded-xl border border-amber-300 bg-[#fff8e8] p-4"><h2 className="flex items-center gap-2 text-sm font-semibold text-amber-950"><AlertTriangle size={17} /> Report needs attention</h2><ul className="mt-2 space-y-1 text-sm leading-6 text-amber-950">{report.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></section>}
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5"><div><h2 className="text-lg font-semibold text-slate-900">Category breakdown</h2><p className="mt-1 text-xs text-slate-500">Expand a category to see its subcategories and entries.</p></div><span className="rounded-full bg-[#edf4ef] px-3 py-1.5 text-sm font-semibold tabular-nums text-teal-950">{household}</span></div>
      {report.breakdown.length === 0 ? <div className="px-5 py-9 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#edf4ef] text-teal-900"><ClipboardList size={21} /></div><h3 className="font-semibold text-slate-800">A fresh page for {periodLabel}</h3><p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-slate-500">No household expenses recorded for this period. Add an entry when a purchase is made.</p><button type="button" onClick={onCreate} className="mt-4 min-h-11 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white hover:bg-teal-950">Add first expense</button></div> :
        <div>{report.breakdown.map(node => <BreakdownNode key={node.id} node={node} depth={0} categories={categories} onEdit={onEdit} onDelete={onDelete} />)}</div>}
    </section>
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-4 py-4 sm:px-5"><h2 className="font-semibold text-slate-900">Expense entries</h2><p className="mt-1 text-xs text-slate-500">Newest expense dates first · {report.entries.length} entries</p></div>
      <ExpenseRows entries={report.entries} categories={categories} onEdit={onEdit} onDelete={onDelete} />
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-4 sm:px-5"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#f1f0e9] text-slate-700"><Wallet size={18} /></div><div><h2 className="font-semibold text-slate-900">Loans & advances cash</h2><p className="text-xs text-slate-500">Shown separately and excluded from Total Expenditure.</p></div></div>
      <div className="grid grid-cols-2 divide-x divide-slate-200 border-b border-slate-200"><div className="p-4"><p className="text-xs text-slate-500">Loans disbursed</p><p className="mt-1 font-semibold tabular-nums text-slate-900">{formatMoney(report.loansTotal)}</p></div><div className="p-4"><p className="text-xs text-slate-500">Advances disbursed</p><p className="mt-1 font-semibold tabular-nums text-slate-900">{formatMoney(report.advancesTotal)}</p></div></div>
      {report.disbursements.length ? <div className="divide-y divide-slate-100 px-2 py-1">{report.disbursements.map(record => <Link key={record.id} href={tenantPath(householdDetailPath(record))} className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 text-sm hover:bg-slate-50"><span className="truncate text-slate-700">{record.employeeName} · {formatDate(record.date)} · {record.type === "loan" ? "Loan" : "Advance"}</span><span className="shrink-0 font-medium tabular-nums text-slate-800">{formatMoney(record.amount)}</span></Link>)}</div> : <p className="px-4 py-4 text-sm text-slate-500">No loan or advance disbursements in this period.</p>}
      <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Loan and advance recoveries are not counted as expenditure.</p>
    </section>
  </>;
}

function CategoryManager({ categories, loading, error, mutation, deleteMutation, onRetry, vendors, vendorsLoading, vendorsError, vendorsMutation, onRetryVendors }: {
  categories: HouseholdCategory[]; loading: boolean; error: unknown; mutation: ReturnType<typeof useHouseholdExpenses>["saveCategory"]; onRetry: () => void;
  deleteMutation: ReturnType<typeof useHouseholdExpenses>["deleteCategory"];
  vendors: import("@shared/household-expenses").HouseholdVendor[]; vendorsLoading: boolean; vendorsError: unknown;
  vendorsMutation: ReturnType<typeof useHouseholdExpenses>["saveVendor"]; onRetryVendors: () => void;
}) {
  const { tenantPath } = useTenant();
  const [parentId, setParentId] = useState("");
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<HouseholdCategory | null>(null);
  const [confirming, setConfirming] = useState<HouseholdCategory | null>(null);
  const [formError, setFormError] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const [focusName, setFocusName] = useState(false);
  useEffect(() => {
    if (focusName) {
      nameRef.current?.focus();
      setFocusName(false);
    }
  }, [focusName]);
  const activeParents = categories.filter(category => categoryAvailable(category, categories) && category.level < 3);
  const children = (id: string | null) => categories.filter(category => category.parentId === id);
  const roots = children(null);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setFormError("Enter a category name."); return; }
    mutation.mutate({ id: editing?.id, name: name.trim(), ...(editing ? {} : { parentId: parentId || null }) }, { onSuccess: () => { setName(""); setParentId(""); setEditing(null); setFormError(""); }, onError: err => setFormError(errorMessage(err)) });
  };
  const startEdit = (category: HouseholdCategory) => { setEditing(category); setName(category.name); setParentId(category.parentId || ""); setFormError(""); };
  const addSubcategory = (category: HouseholdCategory) => {
    setEditing(null);
    setParentId(category.id);
    setName("");
    setFormError("");
    setFocusName(true);
  };
  const confirmDelete = () => {
    if (!confirming) return;
    const deletedId = confirming.id;
    deleteMutation.mutate(deletedId, { onSuccess: () => {
      setConfirming(null);
      if (editing?.id === deletedId) {
        setEditing(null);
        setName("");
        setParentId("");
        setFormError("");
      } else if (parentId === deletedId) {
        setParentId("");
        setFormError("The selected parent was deleted. Choose another parent or create a main category.");
      }
    } });
  };
  const renderCategory = (category: HouseholdCategory, depth: number) => <div key={category.id}>
    <div className="flex min-h-[58px] items-center gap-2 border-b border-slate-100 px-3 sm:gap-3 sm:px-4" style={{ paddingLeft: `${12 + depth * 22}px` }}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${category.archived ? "bg-slate-300" : "bg-teal-700"}`} /><span className={`min-w-0 flex-1 truncate text-sm font-medium ${category.archived ? "text-slate-400 line-through" : "text-slate-800"}`}>{category.name}</span>
      <span className="hidden rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-500 sm:inline">{["", "Main", "Subcategory", "Detail"][category.level]}</span>
      {category.archived && <span className="hidden text-xs text-amber-700 sm:inline">Archived</span>}
      {categoryAvailable(category, categories) && category.level < 3 && <button type="button" onClick={() => addSubcategory(category)} className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-teal-900 hover:bg-teal-50 focus:outline-none focus:ring-2 focus:ring-teal-700"><Plus size={14} /><span>Add subcategory</span></button>}
      <CategoryActions onEdit={() => startEdit(category)} onDelete={() => { deleteMutation.reset(); setConfirming(category); }} />
    </div>
    {children(category.id).map(child => renderCategory(child, depth + 1))}
  </div>;
  return <div className="mx-auto max-w-4xl px-4 pb-12 pt-5 sm:px-6 lg:px-8">
    <HouseholdReturnBar href={tenantPath("/household-expenses")} />
     <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-800">Household ledger</p><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Categories &amp; vendors</h1><p className="mt-2 text-sm leading-6 text-slate-600">Add categories and subcategories, then allocate regular vendors. Archived categories remain visible; only unused categories without subcategories can be permanently deleted.</p></div></header>
    {Boolean(error) && <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900"><span>{errorMessage(error)}</span><button onClick={onRetry} className="underline">Retry</button></div>}
    <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-semibold text-slate-900">{editing ? "Rename category" : parentId ? "Add a subcategory" : "Add a category"}</h2>
      <p className="mt-1 text-sm text-slate-500">{editing ? "Changing the name will update how the category appears, including on existing entries." : "Choose no parent for a main category, or nest it under an active category."}</p>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div><label htmlFor="category-name" className="mb-1 block text-xs font-semibold text-slate-600">Category name</label><input ref={nameRef} id="category-name" value={name} onChange={e => setName(e.target.value)} maxLength={100} required className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20" placeholder="For example, Groceries" /></div>
        <div><label htmlFor="category-parent" className="mb-1 block text-xs font-semibold text-slate-600">Parent category</label><select id="category-parent" value={parentId} disabled={!!editing} onChange={e => setParentId(e.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"><option value="">No parent · main category</option>{(editing ? activeParents.filter(category => category.level < editing.level) : activeParents).map(category => <option key={category.id} value={category.id}>{`${"— ".repeat(category.level - 1)}${category.name}`}</option>)}</select></div>
        <div className="flex items-end gap-2"><button type="submit" disabled={mutation.isPending} className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white hover:bg-teal-950 disabled:opacity-60">{mutation.isPending ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}{editing ? "Save name" : "Add"}</button>{editing && <button type="button" onClick={() => { setEditing(null); setName(""); setParentId(""); setFormError(""); }} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700">Cancel</button>}</div>
      </form>
      {(formError || mutation.error) && <p role="alert" className="mt-3 text-sm text-rose-700">{formError || errorMessage(mutation.error)}</p>}
      {!editing && parentId && (categories.find(category => category.id === parentId)?.level ?? 0) >= 3 && <p className="mt-2 text-xs text-amber-800">The category hierarchy is limited to three levels.</p>}
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-200 px-4 py-4"><h2 className="font-semibold text-slate-900">Your categories</h2><p className="mt-1 text-xs text-slate-500">{categories.length} total, including archived</p></div>
      {loading ? <div className="space-y-3 p-5"><div className="h-10 animate-pulse rounded-lg bg-slate-100" /><div className="h-10 animate-pulse rounded-lg bg-slate-100" /></div> : roots.length ? roots.map(root => renderCategory(root, 0)) : <div className="px-5 py-10 text-center"><p className="font-semibold text-slate-800">No categories yet</p><p className="mt-1 text-sm text-slate-500">Add a main category to start organising expenses.</p></div>}
    </section>
    <VendorManager categories={categories} vendors={vendors} loading={vendorsLoading} error={vendorsError} mutation={vendorsMutation} onRetry={onRetryVendors} />
     {confirming && <ConfirmDialog title="Permanently delete this category?" confirmLabel="Delete category" danger busy={deleteMutation.isPending} onClose={() => { if (!deleteMutation.isPending) setConfirming(null); }} onConfirm={confirmDelete}>
       <p><strong>{confirming.name}</strong> will be permanently removed. This cannot be undone.</p>
       <ul className="mt-2 list-disc space-y-1 pl-5">
         <li>Existing expenses are not deleted or changed.</li>
         <li>Categories with expenses or subcategories cannot be deleted.</li>
         <li>Allocations for this category are removed from regular vendors; vendor records remain.</li>
       </ul>
       {deleteMutation.error && <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">{errorMessage(deleteMutation.error)}</p>}
     </ConfirmDialog>}
  </div>;
}

function AdminHouseholdExpenses() {
  const [location] = useLocation();
  const mode = location.endsWith("/history") ? "history" : location.endsWith("/categories") ? "categories" : "current";
  return <ReportContents key={mode} mode={mode} />;
}

export default function HouseholdExpenses() {
  const { user, isLoading } = useAuth();
  const { slug } = useParams<{ slug: string }>();
  if (isLoading) return <div className="mx-auto max-w-4xl px-4 py-12"><div className="h-28 animate-pulse rounded-2xl bg-[#e4e8df]" /></div>;
  if (user?.role !== "admin" && user?.role !== "super_admin") return <main className="mx-auto max-w-xl px-5 py-16"><section className="rounded-2xl border border-amber-300 bg-[#fff8e8] p-6"><div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-900"><AlertTriangle size={19} /></div><h1 className="text-xl font-semibold text-slate-900">Admin access required</h1><p className="mt-2 text-sm leading-6 text-slate-700">Household expense records are private and available only to organisation administrators.</p><Link href={`/t/${slug || ""}/`} className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white">Return to dashboard</Link></section></main>;
  return <AdminHouseholdExpenses />;
}

