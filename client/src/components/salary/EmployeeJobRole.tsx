import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2, Save } from "lucide-react";
import { apiRequest, queryClient } from "../../lib/queryClient";

type Props = {
  employeeId: string;
  jobRole: string | null | undefined;
};

export function EmployeeJobRole({ employeeId, jobRole }: Props) {
  const [draft, setDraft] = useState(jobRole ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(jobRole ?? "");
    setSaved(false);
  }, [employeeId, jobRole]);

  const saveRole = useMutation({
    mutationFn: () => apiRequest(`/api/employees/${employeeId}`, {
      method: "PUT",
      body: JSON.stringify({ jobRole: draft.trim() || null }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employeeId}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/employees/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/me/employee"] });
      setSaved(true);
    },
  });

  const hasChanges = draft !== (jobRole ?? "");

  return (
    <section className="mb-6 rounded-xl border border-[#c9ded7] bg-[#f7faf8] p-4 sm:p-5">
      <div className="mb-3">
        <label htmlFor="salary-employee-job-role" className="block text-sm font-semibold text-[#244b3e]">
          Role / work description
        </label>
        <p className="mt-1 text-xs text-[#6a8177]">A short label to identify this employee in household records.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="salary-employee-job-role"
          type="text"
          maxLength={120}
          disabled={saveRole.isPending}
          value={draft}
          onChange={event => {
            setDraft(event.target.value);
            setSaved(false);
            saveRole.reset();
          }}
          placeholder="e.g. Nanny 1, Cook, Driver"
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#b9d0c6] bg-white px-3 text-sm text-[#294b3e] outline-none transition focus:border-[#397461] focus:ring-2 focus:ring-[#397461]/20"
        />
        <button
          type="button"
          onClick={() => saveRole.mutate()}
          disabled={saveRole.isPending || !hasChanges}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#285c49] px-4 text-sm font-semibold text-white transition hover:bg-[#1d4939] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saveRole.isPending ? <Loader2 size={15} className="animate-spin" /> : saved ? <Check size={15} /> : <Save size={15} />}
          {saveRole.isPending ? "Saving…" : saved ? "Saved" : "Save role"}
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs">
        <span aria-live="polite" className={saveRole.isError ? "text-[#9b4938]" : "text-[#71877e]"}>
          {saveRole.isError
            ? "Could not save role. Please try again."
            : saved
              ? "Role saved."
              : ""}
        </span>
        <span className="shrink-0 text-[#809188]">{draft.length}/120</span>
      </div>
    </section>
  );
}
