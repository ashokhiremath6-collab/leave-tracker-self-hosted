import React, { useState } from "react";
import { MoreVertical, Plus, Trash2 } from "lucide-react";
import { expenseItemAmount } from "@shared/household-expenses";

export type ExpenseItemDraft = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  rate?: string;
};

const inputClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20";

export function ExpenseItems({ items, onChange, onRemove, onAdd, maxItems = 100 }: {
  items: ExpenseItemDraft[];
  onChange: (id: string, field: "name" | "quantity" | "unit" | "rate", value: string) => void;
  onRemove: (id: string) => void;
  onAdd: () => void;
  maxItems?: number;
}) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<ExpenseItemDraft | null>(null);
  const canAdd = items.length < maxItems;

  return <section aria-labelledby="expense-items-title" className="rounded-xl border border-[#d8dfd7] bg-[#f3f5ef] p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 id="expense-items-title" className="text-sm font-semibold text-slate-900">Item breakdown <span className="font-normal text-slate-500">Optional</span></h3>
        <p className="mt-1 max-w-lg text-xs leading-5 text-slate-600">Add a per-unit rate to calculate each line and the full purchase total.</p>
      </div>
      <button type="button" disabled={!canAdd} onClick={onAdd} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-teal-800/30 bg-white px-3 text-sm font-semibold text-teal-950 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50">
        <Plus size={16} /> Add item
      </button>
    </div>

    {items.length > 0 ? <div className="mt-4 space-y-3">
      {items.map((item, index) => {
        let lineAmount: string | null = null;
        if ((item.rate || "").trim()) {
          try { lineAmount = expenseItemAmount({ quantity: item.quantity, rate: item.rate }); } catch { lineAmount = null; }
        }
        return <div key={item.id} className="relative rounded-lg border border-slate-200 bg-[#fffefa] p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-teal-900">Item {index + 1}</p>
          <div className="relative">
            <button type="button" aria-label={`Actions for item ${index + 1}`} aria-haspopup="menu" aria-expanded={menuFor === item.id} onClick={() => setMenuFor(menuFor === item.id ? null : item.id)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700"><MoreVertical size={18} /></button>
            {menuFor === item.id && <div role="menu" className="absolute right-0 z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
              <button role="menuitem" type="button" onClick={() => { setMenuFor(null); setConfirming(item); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-rose-700 hover:bg-rose-50"><Trash2 size={15} /> Remove item</button>
            </div>}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(100px,0.7fr)_minmax(100px,0.7fr)_minmax(112px,0.8fr)]">
          <div><label htmlFor={`expense-item-name-${item.id}`} className="mb-1 block text-xs font-medium text-slate-600">Item name</label><input id={`expense-item-name-${item.id}`} maxLength={250} value={item.name} onChange={event => onChange(item.id, "name", event.target.value)} placeholder="e.g. Tomatoes" className={inputClass} /></div>
          <div><label htmlFor={`expense-item-quantity-${item.id}`} className="mb-1 block text-xs font-medium text-slate-600">Quantity</label><input id={`expense-item-quantity-${item.id}`} type="number" inputMode="decimal" min="0.0001" step="0.0001" value={item.quantity} onChange={event => onChange(item.id, "quantity", event.target.value)} placeholder="e.g. 1.5" className={inputClass} /></div>
          <div><label htmlFor={`expense-item-rate-${item.id}`} className="mb-1 block text-xs font-medium text-slate-600">Rate <span className="font-normal text-slate-500">₹ / unit</span></label><div className="relative"><span aria-hidden="true" className="absolute left-3 top-3 text-sm text-slate-500">₹</span><input id={`expense-item-rate-${item.id}`} type="text" inputMode="decimal" maxLength={15} value={item.rate ?? ""} onChange={event => onChange(item.id, "rate", event.target.value)} placeholder="0.00" className={`${inputClass} pl-8`} /></div></div>
          <div><label htmlFor={`expense-item-unit-${item.id}`} className="mb-1 block text-xs font-medium text-slate-600">Unit <span className="font-normal text-slate-500">Optional</span></label><input id={`expense-item-unit-${item.id}`} maxLength={50} value={item.unit} onChange={event => onChange(item.id, "unit", event.target.value)} placeholder="kg, bunch…" className={inputClass} /></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Calculated item amount</span>
          <span className="text-sm font-semibold tabular-nums text-slate-900">{lineAmount === null ? "—" : `₹${lineAmount}`}</span>
        </div>
      </div>;})}
      {items.length >= maxItems && <p className="text-xs text-slate-500">Maximum of {maxItems} items reached.</p>}
    </div> : <div className="mt-4 rounded-lg border border-dashed border-[#c5d0c5] bg-white/70 px-4 py-5 text-center">
      <p className="text-sm font-medium text-slate-700">No item details added</p>
        <p className="mt-1 text-xs text-slate-500">Keep a single purchase amount, or add items with rate and quantity.</p>
    </div>}

    {confirming && <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setConfirming(null); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="remove-expense-item-title" className="w-full max-w-sm rounded-t-2xl border border-slate-200 bg-[#fffefa] p-5 shadow-2xl sm:rounded-2xl">
        <h3 id="remove-expense-item-title" className="text-base font-semibold text-slate-900">Remove this item?</h3>
        <p className="mt-2 break-words text-sm leading-6 text-slate-600">{confirming.name.trim() || "This item"} will be removed from the breakdown. If rates are entered, the purchase total will recalculate.</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setConfirming(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Keep item</button>
          <button type="button" onClick={() => { onRemove(confirming.id); setConfirming(null); }} className="min-h-11 rounded-lg bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800">Remove item</button>
        </div>
      </section>
    </div>}
  </section>;
}
