import { useEffect, useState } from "react";
import { CalendarDays, Check, CircleHelp, LoaderCircle, MoreVertical, Pencil, RotateCcw } from "lucide-react";
import type { SalaryPaymentSummary } from "@shared/salary-payments";
import { indiaToday } from "@shared/household-expenses";
import { useSalaryPayment } from "../../hooks/useSalaryPayment";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function money(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return `₹${value}`;
  return `₹${match[1]}${BigInt(match[2]).toLocaleString("en-IN")}.${(match[3] || "").padEnd(2, "0")}`;
}

function sourceText(source: SalaryPaymentSummary["source"]) {
  if (source === "assumed") return "Assumed equal to salary due";
  if (source === "saved") return "Saved adjustment";
  return "Existing recorded payment";
}

export function SalaryPaidCard({ employeeId, isAdmin, initialMonth, initialYear }: { employeeId: string; isAdmin: boolean; initialMonth?: number; initialYear?: number }) {
  const today = indiaToday().split("-");
  const [month, setMonth] = useState(initialMonth || Number(today[1]));
  const [year, setYear] = useState(initialYear || Number(today[0]));
  const { summary, save } = useSalaryPayment(employeeId, month, year);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [salaryPaid, setSalaryPaid] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [notes, setNotes] = useState("");
  const data = summary.data;
  const availableYears = Array.from({ length: Number(today[0]) - 1899 }, (_, index) => Number(today[0]) - index);

  useEffect(() => {
    setEditing(false);
    setMenuOpen(false);
  }, [employeeId, month, year]);

  const startEdit = () => {
    if (!data) return;
    setSalaryPaid(data.salaryPaid);
    setPaymentDate(data.paymentDate || `${year}-${String(month).padStart(2, "0")}-01`);
    setNotes(data.notes || "");
    setEditing(true);
    setMenuOpen(false);
  };
  const savePayment = (event: React.FormEvent) => {
    event.preventDefault();
    save.mutate({ month, year, salaryPaid, paymentDate, notes: notes.trim() || null }, { onSuccess: () => setEditing(false) });
  };

  return <section className="overflow-hidden rounded-xl border border-teal-200 bg-white shadow-sm">
    <div className="flex flex-col gap-3 border-b border-teal-100 bg-[#edf4ef] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2"><CalendarDays size={17} className="text-teal-800" /><div><h2 className="font-semibold text-slate-900">Salary paid</h2><p className="text-xs text-slate-600">Recorded separately from loan and advance activity.</p></div></div>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="salary-month">Month</label>
        <select id="salary-month" value={month} onChange={event => setMonth(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 focus:ring-2 focus:ring-teal-700">{months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select>
        <label className="sr-only" htmlFor="salary-year">Year</label>
        <select id="salary-year" value={year} onChange={event => setYear(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 focus:ring-2 focus:ring-teal-700">{availableYears.map(item => <option key={item} value={item}>{item}</option>)}</select>
        {isAdmin && data && !editing && <div className="relative">
          <button type="button" aria-label="Salary actions" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"><MoreVertical size={18} /></button>
          {menuOpen && <div role="menu" className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl"><button role="menuitem" type="button" onClick={startEdit} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil size={15} /> Edit paid amount</button></div>}
        </div>}
      </div>
    </div>
    {summary.isLoading && <div aria-label="Loading salary summary" className="space-y-3 p-5"><div className="h-5 w-40 animate-pulse rounded bg-slate-100" /><div className="h-8 w-56 animate-pulse rounded bg-slate-100" /></div>}
    {summary.error && <div role="alert" className="flex items-center justify-between gap-3 p-4 text-sm text-rose-800"><span>Could not load this salary summary.</span><button type="button" onClick={() => summary.refetch()} className="min-h-10 rounded-lg border border-rose-300 px-3 font-medium">Retry</button></div>}
    {data && !editing && <div className="p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div><p className="text-xs text-slate-500">Salary due</p><p className="mt-1 font-semibold tabular-nums text-slate-800">{money(data.salaryDue)}</p></div>
        <div><p className="text-xs text-slate-500">Salary paid</p><p className="mt-1 text-lg font-semibold tabular-nums text-teal-950">{money(data.salaryPaid)}</p></div>
        <div className="col-span-2 sm:col-span-1"><p className="text-xs text-slate-500">Payment date</p><p className="mt-1 text-sm font-medium text-slate-800">{data.paymentDate || "Not recorded"}</p></div>
      </div>
      <p className="mt-4 flex items-start gap-2 rounded-lg bg-[#f4f4ed] px-3 py-2.5 text-xs leading-5 text-slate-700"><CircleHelp size={15} className="mt-0.5 shrink-0 text-teal-800" />{sourceText(data.source)}{data.source === "assumed" ? " — this is a reporting assumption, not confirmation of cash received." : "."}</p>
      {data.notes && <p className="mt-2 text-sm text-slate-600">{data.notes}</p>}
    </div>}
    {editing && data && <form onSubmit={savePayment} className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-slate-600">Adjust the paid amount for {months[month - 1]} {year}.</p><button type="button" onClick={() => setSalaryPaid(data.salaryDue)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-300 px-3 text-sm font-medium text-teal-900 hover:bg-teal-50"><RotateCcw size={15} /> Use Salary Due</button></div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor="salary-paid-value" className="mb-1 block text-xs font-semibold text-slate-600">Salary Paid (₹)</label><input id="salary-paid-value" type="number" step="0.01" min="0" required value={salaryPaid} onChange={event => setSalaryPaid(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20" /></div>
        <div><label htmlFor="salary-payment-date" className="mb-1 block text-xs font-semibold text-slate-600">Payment date</label><input id="salary-payment-date" type="date" required min={data?.period.start} max={data?.period.end} value={paymentDate} onChange={event => setPaymentDate(event.target.value)} className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20" /></div>
      </div>
      <div><label htmlFor="salary-payment-notes" className="mb-1 block text-xs font-semibold text-slate-600">Notes (optional)</label><textarea id="salary-payment-notes" rows={2} maxLength={500} value={notes} onChange={event => setNotes(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20" /></div>
      {save.error && <p role="alert" className="text-sm text-rose-700">{save.error.message}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditing(false)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700">Cancel</button><button type="submit" disabled={save.isPending || !salaryPaid || !paymentDate} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white hover:bg-teal-950 disabled:opacity-60">{save.isPending ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}Save adjustment</button></div>
    </form>}
    {!summary.isLoading && !summary.error && !data && <p className="p-5 text-sm text-slate-600">No salary summary is available for this employee and period.</p>}
  </section>;
}
