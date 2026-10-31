import React, { useEffect, useRef, useState } from "react";
import { Edit2, MoreVertical, Trash2 } from "lucide-react";

export function LocationActionsMenu({ name, onEdit, onDelete }: {
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", closeOutside);
    return () => document.removeEventListener("mousedown", closeOutside);
  }, [open]);

  return (
    <div ref={container} className="relative inline-block" onKeyDown={event => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button
        ref={trigger}
        type="button"
        aria-label={`Actions for ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="More actions"
        className="text-gray-600 hover:text-gray-900 p-2 rounded hover:bg-gray-50"
        onClick={() => setOpen(value => !value)}
      >
        <MoreVertical size={18} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label={`Actions for ${name}`} className="absolute right-0 top-full z-50 mt-1 min-w-[140px] rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          <button type="button" role="menuitem"
            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
            onClick={() => { setOpen(false); onEdit(); }}>
            <Edit2 size={16} aria-hidden="true" /> Edit
          </button>
          <button type="button" role="menuitem"
            className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
            onClick={() => { setOpen(false); onDelete(); }}>
            <Trash2 size={16} aria-hidden="true" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}
