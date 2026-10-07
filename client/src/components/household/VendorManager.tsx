import { useMemo, useState } from "react";
import { Archive, Check, LoaderCircle, MoreVertical, Pencil, Plus, RotateCcw, Store, X } from "lucide-react";
import type { HouseholdCategory, HouseholdVendor } from "@shared/household-expenses";

function message(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }

function VendorMenu({ archived, onEdit, onArchive }: { archived: boolean; onEdit: () => void; onArchive: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="relative">
    <button type="button" aria-label="Vendor actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-[#f1f0e9] focus:outline-none focus:ring-2 focus:ring-teal-700"><MoreVertical size={18} /></button>
    {open && <div role="menu" className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
      <button type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil size={15} /> Edit shop</button>
      <button type="button" role="menuitem" onClick={() => { setOpen(false); onArchive(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-amber-800 hover:bg-amber-50">{archived ? <RotateCcw size={15} /> : <Archive size={15} />}{archived ? "Restore" : "Archive"}</button>
    </div>}
  </div>;
}

export function VendorManager({ categories, vendors, loading, error, mutation, onRetry }: {
  categories: HouseholdCategory[]; vendors: HouseholdVendor[]; loading: boolean; error: unknown;
  mutation: { isPending: boolean; error: unknown; mutate: (input: { id?: string; name?: string; categoryIds?: string[]; archived?: boolean }, options?: { onSuccess?: () => void; onError?: (error: unknown) => void }) => void };
  onRetry: () => void;
}) {
  const [name, setName] = useState("");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<HouseholdVendor | null>(null);
  const [confirming, setConfirming] = useState<HouseholdVendor | null>(null);
  const [formError, setFormError] = useState("");
  const available = useMemo(() => categories, [categories]);
  const categoryName = (id: string) => {
    const category = categories.find(item => item.id === id);
    if (!category) return "Unavailable category";
    const names = [category.name];
    let parentId = category.parentId;
    while (parentId) {
      const parent = categories.find(item => item.id === parentId);
      if (!parent) break;
      names.unshift(parent.name);
      parentId = parent.parentId;
    }
    return names.join(" / ");
  };
  const startEdit = (vendor: HouseholdVendor) => { setEditing(vendor); setName(vendor.name); setCategoryIds(vendor.categoryIds || []); setFormError(""); };
  const reset = () => { setEditing(null); setName(""); setCategoryIds([]); setFormError(""); };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setFormError("Enter a shop name."); return; }
    if (!categoryIds.length) { setFormError("Allocate this shop to at least one category."); return; }
    mutation.mutate({ id: editing?.id, name: name.trim(), categoryIds }, { onSuccess: reset, onError: err => setFormError(message(err)) });
  };
  const toggleCategory = (id: string) => setCategoryIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  const archive = () => {
    if (!confirming) return;
    mutation.mutate({ id: confirming.id, archived: !confirming.archived }, { onSuccess: () => setConfirming(null), onError: err => setFormError(message(err)) });
  };

  return <section className="mt-6 rounded-2xl border border-[#d9ded5] bg-[#fffefa] shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e5dc] bg-[#f3f4ec] px-4 py-4 sm:px-5">
      <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#dce9dd] text-teal-900"><Store size={19} /></span><div><h2 className="font-semibold text-slate-900">Regular vendors</h2><p className="mt-0.5 text-xs text-slate-600">Keep familiar vendors ready for the right category paths.</p></div></div>
      <span className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">{vendors.filter(v => !v.archived).length} active</span>
    </div>
    <div className="grid gap-0 lg:grid-cols-[minmax(260px,0.82fr)_1.18fr]">
      <form onSubmit={submit} className="border-b border-[#e3e5dc] p-4 sm:p-5 lg:border-b-0 lg:border-r">
        <h3 className="text-sm font-semibold text-slate-900">{editing ? "Edit regular vendor" : "Add a regular vendor"}</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">Choose one or more categories. Vendors appear when an expense uses any allocated category or its descendants.</p>
        <label htmlFor="vendor-name" className="mb-1 mt-4 block text-xs font-semibold text-slate-600">Vendor name</label>
        <input id="vendor-name" maxLength={150} required value={name} onChange={e => setName(e.target.value)} placeholder="For example, Lakshmi General Store" className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20" />
        <fieldset className="mt-4">
          <legend className="mb-2 text-xs font-semibold text-slate-600">Allocate categories <span className="font-normal text-slate-500">({categoryIds.length} selected)</span></legend>
          {available.length ? <div className="max-h-52 space-y-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2">{available.map(category => <label key={category.id} className={`flex min-h-10 items-center gap-2 rounded-md px-2 text-sm ${category.archived ? "cursor-not-allowed text-slate-400" : "cursor-pointer text-slate-700 hover:bg-[#f3f4ec]"}`}>
            <input type="checkbox" checked={categoryIds.includes(category.id)} disabled={category.archived && !categoryIds.includes(category.id)} onChange={() => toggleCategory(category.id)} className="h-4 w-4 accent-teal-800" />
            <span className="min-w-0 truncate">{`${categoryName(category.id)}${category.archived ? " · archived" : ""}`}</span>
          </label>)}</div> : <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">Create an active category before allocating shops.</p>}
        </fieldset>
        {formError && <p role="alert" className="mt-3 text-sm text-rose-700">{formError}</p>}
        <div className="mt-4 flex gap-2"><button type="submit" disabled={mutation.isPending || !available.length} className="flex min-h-11 items-center gap-2 rounded-lg bg-teal-900 px-4 text-sm font-semibold text-white hover:bg-teal-950 disabled:opacity-60">{mutation.isPending ? <LoaderCircle size={16} className="animate-spin" /> : editing ? <Check size={16} /> : <Plus size={16} />}{editing ? "Save vendor" : "Add vendor"}</button>{editing && <button type="button" onClick={reset} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>}</div>
        {Boolean(mutation.error) && <p role="alert" className="mt-2 text-sm text-rose-700">{message(mutation.error)}</p>}
      </form>
      <div>
        <div className="border-b border-[#e3e5dc] px-4 py-3 sm:px-5"><h3 className="text-sm font-semibold text-slate-900">Saved shops</h3><p className="mt-0.5 text-xs text-slate-500">{vendors.length} total · archived shops can be restored</p></div>
        {Boolean(error) && <div role="alert" className="m-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"><span>Could not load regular shops. {message(error)}</span><button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Retry</button></div>}
        {loading ? <div aria-label="Loading shops" className="space-y-3 p-5"><div className="h-12 animate-pulse rounded-lg bg-[#eef0e8]" /><div className="h-12 animate-pulse rounded-lg bg-[#eef0e8]" /><div className="h-12 animate-pulse rounded-lg bg-[#eef0e8]" /></div> :
          vendors.length ? <div className="divide-y divide-slate-100">{vendors.map(vendor => <article key={vendor.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
            <span className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${vendor.archived ? "bg-slate-100 text-slate-400" : "bg-[#e7eee5] text-teal-900"}`}><Store size={15} /></span>
            <div className="min-w-0 flex-1"><p className={`truncate text-sm font-semibold ${vendor.archived ? "text-slate-400" : "text-slate-800"}`}>{vendor.name}{vendor.archived && <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-amber-700">Archived</span>}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{vendor.categoryIds.length ? vendor.categoryIds.map(categoryName).join(" · ") : "No category allocated"}</p></div>
            <VendorMenu archived={vendor.archived} onEdit={() => startEdit(vendor)} onArchive={() => setConfirming(vendor)} />
          </article>)}</div> : <div className="px-5 py-10 text-center"><p className="font-semibold text-slate-800">No shops saved yet</p><p className="mt-1 text-sm text-slate-500">Add the places your household visits often.</p></div>}
      </div>
    </div>
    {confirming && <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) setConfirming(null); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="vendor-confirm-title" className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-[#fffefa] p-6 shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-800">Regular shop</p><h3 id="vendor-confirm-title" className="mt-1 text-lg font-semibold text-slate-900">{confirming.archived ? "Restore this shop?" : "Archive this shop?"}</h3></div><button type="button" onClick={() => setConfirming(null)} aria-label="Close confirmation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
        <p className="mt-3 text-sm leading-6 text-slate-600"><strong className="text-slate-800">{confirming.name}</strong> {confirming.archived ? "will be available again for new expense entries." : "will no longer appear as a regular selection. Existing expense records remain unchanged."}</p>
        {Boolean(mutation.error) && <p role="alert" className="mt-3 text-sm text-rose-700">{message(mutation.error)}</p>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setConfirming(null)} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700">Cancel</button><button type="button" disabled={mutation.isPending} onClick={archive} className={`min-h-11 rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-60 ${confirming.archived ? "bg-teal-900 hover:bg-teal-950" : "bg-amber-800 hover:bg-amber-900"}`}>{mutation.isPending ? "Saving…" : confirming.archived ? "Restore shop" : "Archive shop"}</button></div>
      </section>
    </div>}
  </section>;
}
