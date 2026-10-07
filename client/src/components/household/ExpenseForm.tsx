import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, RefreshCw, Store } from "lucide-react";
import { Link } from "wouter";
import { eligibleVendors, expenseInputSchema, indiaToday, categoryAvailable, type ExpenseInput, type HouseholdCategory, type HouseholdExpense, type HouseholdExpenseItem, type HouseholdVendor } from "@shared/household-expenses";
import { useTenant } from "../../contexts/TenantContext";
import { ExpenseItems, type ExpenseItemDraft } from "./ExpenseItems";

type FormState = {
  expenseDate: string; amount: string; description: string; categoryId: string;
  subcategoryId: string; subsubcategoryId: string; quantity: string; unit: string;
  vendor: string; vendorId: string; vendorMode: "none" | "regular" | "other"; paymentMethod: string; notes: string;
};
const emptyForm = (): FormState => ({ expenseDate: indiaToday(), amount: "", description: "", categoryId: "", subcategoryId: "", subsubcategoryId: "", quantity: "", unit: "", vendor: "", vendorId: "", vendorMode: "none", paymentMethod: "", notes: "" });
const controlClass = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-800 focus:ring-2 focus:ring-teal-800/20";
let itemIdCounter = 0;
const newItemId = () => `expense-item-${++itemIdCounter}`;

export function ExpenseForm({ categories, vendors, vendorLoading, vendorError, onRetryVendors, initial, saving, apiError, onCancel, onSubmit }: { categories: HouseholdCategory[]; vendors: HouseholdVendor[]; vendorLoading: boolean; vendorError: unknown; onRetryVendors: () => void; initial: HouseholdExpense | null; saving: boolean; apiError: string | null; onCancel: () => void; onSubmit: (values: ExpenseInput) => void }) {
  const { tenantPath } = useTenant();
  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [items, setItems] = useState<ExpenseItemDraft[]>([]);
  const [itemsTouched, setItemsTouched] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!initial) { setForm(emptyForm()); setItems([]); setItemsTouched(false); return; }
    const regularVendor = initial.vendorId ? vendors.find(vendor => vendor.id === initial.vendorId) : undefined;
    setForm({
      expenseDate: initial.expenseDate.slice(0, 10), amount: initial.amount, description: initial.description,
      categoryId: initial.categoryId, subcategoryId: initial.subcategoryId || "", subsubcategoryId: initial.subsubcategoryId || "",
      quantity: initial.quantity || "", unit: initial.unit || "", vendor: initial.vendor || "",
      vendorId: initial.vendorId || "", vendorMode: regularVendor || initial.vendorId ? "regular" : initial.vendor ? "other" : "none",
      paymentMethod: initial.paymentMethod || "", notes: initial.notes || "",
    });
    const savedItems = initial.items?.length
      ? initial.items.map((item: HouseholdExpenseItem) => ({ id: newItemId(), name: item.name, quantity: item.quantity, unit: item.unit || "" }))
      : initial.quantity && /^\d{1,10}(\.\d{1,4})?$/.test(initial.quantity) && Number(initial.quantity) > 0
        ? [{ id: newItemId(), name: initial.description, quantity: initial.quantity, unit: initial.unit || "" }]
        : [];
    setItems(savedItems);
    setItemsTouched(!!initial.items?.length);
  }, [initial]);

  const get = (id: string) => categories.find(category => category.id === id);
  const root = get(form.categoryId);
  const sub = get(form.subcategoryId);
  const unchanged = !!initial && form.categoryId === initial.categoryId && (form.subcategoryId || null) === initial.subcategoryId && (form.subsubcategoryId || null) === initial.subsubcategoryId;
  const preservedIds = unchanged ? new Set([initial.categoryId, initial.subcategoryId, initial.subsubcategoryId].filter(Boolean)) : new Set<string>();
  const rootOptions = categories.filter(item => item.level === 1 && !item.parentId && (categoryAvailable(item, categories) || preservedIds.has(item.id)));
  const subOptions = categories.filter(item => item.parentId === form.categoryId && (categoryAvailable(item, categories) || preservedIds.has(item.id)));
  const leafOptions = categories.filter(item => item.parentId === form.subcategoryId && (categoryAvailable(item, categories) || preservedIds.has(item.id)));
  const pathIds = useMemo(() => [form.categoryId, form.subcategoryId, form.subsubcategoryId].filter(Boolean), [form.categoryId, form.subcategoryId, form.subsubcategoryId]);
  const eligible = useMemo(() => eligibleVendors(vendors, pathIds), [vendors, pathIds]);
  const selectedRegular = vendors.find(vendor => vendor.id === form.vendorId);
  const visibleRegular = eligible.filter(vendor => !vendor.archived || (unchanged && vendor.id === initial?.vendorId));
  if (unchanged && initial?.vendorId && selectedRegular && !visibleRegular.some(vendor => vendor.id === selectedRegular.id)) visibleRegular.push(selectedRegular);

  const update = (key: keyof FormState, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  const updateItem = (id: string, field: "name" | "quantity" | "unit", value: string) => {
    setItemsTouched(true);
    setItems(previous => previous.map(item => item.id === id ? { ...item, [field]: value } : item));
  };
  const addItem = () => {
    if (items.length >= 100) return;
    setItemsTouched(true);
    setItems(previous => previous.length >= 100 ? previous : [...previous, { id: newItemId(), name: "", quantity: "", unit: "" }]);
  };
  const removeItem = (id: string) => {
    setItemsTouched(true);
    setItems(previous => previous.filter(item => item.id !== id));
  };
  const changeRoot = (categoryId: string) => setForm(previous => ({ ...previous, categoryId, subcategoryId: "", subsubcategoryId: "", vendor: "", vendorId: "", vendorMode: "none" }));
  const changeSub = (subcategoryId: string) => {
    const nextPath = [form.categoryId, subcategoryId].filter(Boolean);
    const nextEligible = eligibleVendors(vendors, nextPath);
    setForm(previous => {
      const keepsOriginalPath = !!initial && form.categoryId === initial.categoryId && (subcategoryId || null) === initial.subcategoryId && !initial.subsubcategoryId;
      const keepRegular = previous.vendorMode === "regular" && !!previous.vendorId && (nextEligible.some(v => v.id === previous.vendorId) || (keepsOriginalPath && previous.vendorId === initial?.vendorId));
      const historicalPath = keepsOriginalPath && previous.vendorId === initial?.vendorId;
      const currentLabel = vendors.find(v => v.id === previous.vendorId)?.name || previous.vendor;
      return { ...previous, subcategoryId, subsubcategoryId: "", ...(keepRegular ? { vendor: historicalPath ? previous.vendor : currentLabel } : { vendor: "", vendorId: "", vendorMode: "none" as const }) };
    });
  };
  const changeLeaf = (subsubcategoryId: string) => {
    const nextPath = [form.categoryId, form.subcategoryId, subsubcategoryId].filter(Boolean);
    const nextEligible = eligibleVendors(vendors, nextPath);
    setForm(previous => {
      const keepsOriginalPath = !!initial && form.categoryId === initial.categoryId && (form.subcategoryId || null) === initial.subcategoryId && (subsubcategoryId || null) === initial.subsubcategoryId;
      const keepRegular = previous.vendorMode === "regular" && !!previous.vendorId && (nextEligible.some(v => v.id === previous.vendorId) || (keepsOriginalPath && previous.vendorId === initial?.vendorId));
      const historicalPath = keepsOriginalPath && previous.vendorId === initial?.vendorId;
      const currentLabel = vendors.find(v => v.id === previous.vendorId)?.name || previous.vendor;
      return { ...previous, subsubcategoryId, ...(keepRegular ? { vendor: historicalPath ? previous.vendor : currentLabel } : { vendor: "", vendorId: "", vendorMode: "none" as const }) };
    });
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (form.vendorMode === "regular" && vendorError) { setError("Regular vendors could not be verified. Retry the vendor list or choose Other / None."); return; }
    if (form.vendorMode === "regular" && vendorLoading) { setError("Wait for the regular vendor list to finish loading."); return; }
    if (form.vendorMode === "regular" && !visibleRegular.some(vendor => vendor.id === form.vendorId)) { setError("This regular vendor is not available for the selected category path."); return; }
    if (form.vendorMode === "other" && !form.vendor.trim()) { setError("Enter the vendor name."); return; }
    if (items.length > 100) { setError("An expense can have at most 100 items."); return; }
    for (const item of items) {
      if (!item.name.trim() || !item.quantity.trim()) { setError("Complete the item name and quantity for each row, or remove the incomplete row."); return; }
      if (!/^\d{1,10}(\.\d{1,4})?$/.test(item.quantity.trim()) || Number(item.quantity) <= 0) { setError("Each item quantity must be a positive number with up to four decimal places."); return; }
    }
    const itemValues = items.map(item => ({ name: item.name.trim(), quantity: item.quantity.trim(), unit: item.unit.trim() || null }));
    const keepLegacyOnly = !!initial && !initial.items?.length && !items.length && !itemsTouched;
    const legacyQuantity = items.length ? itemValues[0].quantity : keepLegacyOnly ? form.quantity || null : null;
    const legacyUnit = items.length ? itemValues[0].unit : keepLegacyOnly ? form.unit || null : null;
    const parsed = expenseInputSchema.safeParse({
      ...form,
      subcategoryId: form.subcategoryId || null, subsubcategoryId: form.subsubcategoryId || null,
      quantity: legacyQuantity, unit: legacyUnit, ...(keepLegacyOnly ? {} : { items: itemValues }), vendor: form.vendorMode === "none" ? null : form.vendor || null,
      vendorId: form.vendorMode === "regular" ? form.vendorId : null,
      paymentMethod: form.paymentMethod || null, notes: form.notes || null,
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Review the expense details."); return; }
    onSubmit({ ...parsed.data, vendorMode: form.vendorMode, vendorId: form.vendorMode === "regular" ? form.vendorId : null } as ExpenseInput);
  };

  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="expense-form-title" className="max-h-[94dvh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-[#fffefa] shadow-2xl sm:max-w-2xl sm:rounded-2xl">
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-[#fffefa]/95 px-5 py-4 backdrop-blur sm:px-6">
        <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-800">Household ledger</p><h2 id="expense-form-title" className="mt-1 text-xl font-semibold text-slate-900">{initial ? "Edit expense" : "Add an expense"}</h2></div>
        <button type="button" disabled={saving} onClick={onCancel} aria-label="Back to Household Expenses" className="flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"><ArrowLeft size={18} /> Back</button>
      </div>
      <form onSubmit={submit} className="space-y-5 px-5 py-5 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="expense-date" className="mb-1.5 block text-sm font-medium text-slate-700">Date <span className="text-rose-700">*</span></label><input id="expense-date" type="date" required value={form.expenseDate} onChange={e => update("expenseDate", e.target.value)} className={controlClass} /></div>
          <div><label htmlFor="expense-amount" className="mb-1.5 block text-sm font-medium text-slate-700">Amount (INR) <span className="text-rose-700">*</span></label><div className="relative"><span aria-hidden="true" className="absolute left-3 top-3 text-sm text-slate-500">₹</span><input id="expense-amount" type="number" inputMode="decimal" min="0" step="0.01" required value={form.amount} onChange={e => update("amount", e.target.value)} placeholder="0.00" className={`${controlClass} pl-8`} /></div><p className="mt-1 text-xs text-slate-500">Up to two decimal places.</p></div>
          <div className="sm:col-span-2"><label htmlFor="expense-description" className="mb-1.5 block text-sm font-medium text-slate-700">Description <span className="text-rose-700">*</span></label><input id="expense-description" required maxLength={250} value={form.description} onChange={e => update("description", e.target.value)} placeholder="What was purchased?" className={controlClass} /></div>
        </div>
        <fieldset className="rounded-xl border border-slate-200 bg-[#f7f7f1] p-4"><legend className="px-1 text-sm font-semibold text-slate-800">Category</legend><div className="grid gap-3 sm:grid-cols-3">
          <div><label htmlFor="expense-category" className="mb-1 block text-xs font-medium text-slate-600">Main category <span className="text-rose-700">*</span></label><select id="expense-category" required value={form.categoryId} onChange={e => changeRoot(e.target.value)} className={controlClass}><option value="">Choose category</option>{rootOptions.map(item => <option key={item.id} value={item.id}>{item.name}{item.archived ? " (archived)" : ""}</option>)}</select></div>
          <div><label htmlFor="expense-subcategory" className="mb-1 block text-xs font-medium text-slate-600">Subcategory</label><select id="expense-subcategory" value={form.subcategoryId} disabled={!root} onChange={e => changeSub(e.target.value)} className={`${controlClass} disabled:bg-slate-100`}><option value="">None</option>{subOptions.map(item => <option key={item.id} value={item.id}>{item.name}{item.archived ? " (archived)" : ""}</option>)}</select></div>
          <div><label htmlFor="expense-subsubcategory" className="mb-1 block text-xs font-medium text-slate-600">Further detail</label><select id="expense-subsubcategory" value={form.subsubcategoryId} disabled={!sub} onChange={e => changeLeaf(e.target.value)} className={`${controlClass} disabled:bg-slate-100`}><option value="">None</option>{leafOptions.map(item => <option key={item.id} value={item.id}>{item.name}{item.archived ? " (archived)" : ""}</option>)}</select></div>
        </div><p className="mt-2 text-xs text-slate-500">Archived category selections can stay on an existing expense, but cannot be newly assigned.</p>
          {rootOptions.length === 0 && <p className="mt-2 text-sm text-amber-900">No active categories are available. <Link href={tenantPath("/household-expenses/categories")} className="font-semibold underline">Manage categories</Link></p>}
        </fieldset>
         <ExpenseItems items={items} onChange={updateItem} onRemove={removeItem} onAdd={addItem} />
         <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="expense-vendor-choice" className="mb-1.5 block text-sm font-medium text-slate-700">Shop or vendor <span className="text-xs font-normal text-slate-500">Optional</span></label>
            <div className="relative"><Store size={16} className="pointer-events-none absolute left-3 top-3 text-teal-800" /><select id="expense-vendor-choice" value={form.vendorMode === "regular" ? form.vendorId : form.vendorMode} onChange={e => {
              const value = e.target.value;
              if (value === "other") setForm(p => ({ ...p, vendorMode: "other", vendorId: "", vendor: "" }));
              else if (value === "none") setForm(p => ({ ...p, vendorMode: "none", vendorId: "", vendor: "" }));
              else { const found = vendors.find(vendor => vendor.id === value); setForm(p => ({ ...p, vendorMode: "regular", vendorId: value, vendor: found?.name || "" })); }
            }} className={`${controlClass} pl-9`}><option value="none">None</option>{visibleRegular.length > 0 && <optgroup label="Regular shops">{visibleRegular.map(vendor => <option key={vendor.id} value={vendor.id}>{vendor.id === initial?.vendorId && unchanged && initial.vendor ? initial.vendor : vendor.name}{vendor.archived ? " · archived" : ""}</option>)}</optgroup>}<option value="other">Other shop…</option></select></div>
            {vendorLoading && <p className="mt-1.5 text-xs text-slate-500">Loading regular shops…</p>}
            {Boolean(vendorError) && <div role="alert" className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"><span>Shop list unavailable. Regular shop selection is paused.</span><button type="button" onClick={onRetryVendors} className="inline-flex shrink-0 items-center gap-1 font-semibold underline"><RefreshCw size={12} /> Retry</button></div>}
            {form.vendorMode === "other" && <div className="mt-2"><label htmlFor="expense-vendor" className="mb-1 block text-xs font-medium text-slate-600">Vendor name <span className="text-rose-700">*</span></label><input id="expense-vendor" required maxLength={150} value={form.vendor} onChange={e => update("vendor", e.target.value)} placeholder="Enter shop or provider" className={controlClass} /></div>}
          </div>
          <div className="sm:col-span-2"><label htmlFor="expense-payment" className="mb-1.5 block text-sm font-medium text-slate-700">Payment method</label><input id="expense-payment" maxLength={80} value={form.paymentMethod} onChange={e => update("paymentMethod", e.target.value)} placeholder="Cash, UPI, card…" className={controlClass} /></div>
          <div className="sm:col-span-2"><label htmlFor="expense-notes" className="mb-1.5 block text-sm font-medium text-slate-700">Notes</label><textarea id="expense-notes" maxLength={2000} rows={3} value={form.notes} onChange={e => update("notes", e.target.value)} placeholder="Optional details for your records" className={`${controlClass} min-h-24 py-2.5`} /></div>
        </div>
        {(error || apiError) && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900"><AlertCircle size={17} className="mt-0.5 shrink-0" /><span>{error || apiError}</span></div>}
        <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-slate-200 bg-[#fffefa] py-3 sm:flex-row sm:justify-end">
          <button type="button" disabled={saving} onClick={onCancel} className="min-h-11 rounded-lg border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={saving || (vendorLoading && form.vendorMode === "regular")} className="min-h-11 rounded-lg bg-teal-900 px-5 text-sm font-semibold text-white hover:bg-teal-950 disabled:opacity-60">{saving ? "Saving…" : initial ? "Save changes" : "Save expense"}</button>
        </div>
      </form>
    </section>
  </div>;
}
