import { useState } from "react";
import { Archive, MoreVertical, Pencil, RotateCcw } from "lucide-react";

export function CategoryActions({ archived, onEdit, onArchive }: { archived: boolean; onEdit: () => void; onArchive: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="relative">
    <button type="button" aria-label="Category actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(value => !value)} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-[#f1f0e9] focus:outline-none focus:ring-2 focus:ring-teal-700"><MoreVertical size={18} /></button>
    {open && <div role="menu" className="absolute right-0 z-20 mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
      <button type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil size={15} /> Rename</button>
      <button type="button" role="menuitem" onClick={() => { setOpen(false); onArchive(); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-amber-800 hover:bg-amber-50">{archived ? <RotateCcw size={15} /> : <Archive size={15} />}{archived ? "Restore" : "Archive"}</button>
    </div>}
  </div>;
}
