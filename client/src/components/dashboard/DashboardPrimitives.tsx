import React from "react";
import { Link } from "wouter";
import { AlertCircle, ArrowUpRight, RefreshCw } from "lucide-react";

export function formatRupees(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatIndiaDate(date: string, options?: Intl.DateTimeFormatOptions) {
  const parsed = new Date(`${date.slice(0, 10)}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  }).format(parsed);
}

export function monthLabel(month: number, year: number) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 15, 12)));
}

export function Panel({
  eyebrow,
  title,
  detail,
  action,
  children,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  detail?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-[#dedfd7] bg-[#fffefa] shadow-[0_8px_28px_rgba(34,47,39,0.045)] ${className}`}>
      <div className="flex items-start justify-between gap-4 border-b border-[#e9e8df] px-5 py-5 sm:px-6">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#73806e]">{eyebrow}</p>}
          <h2 className="font-serif text-xl font-semibold tracking-[-0.035em] text-[#1d332b]">{title}</h2>
          {detail && <p className="mt-1 text-sm leading-5 text-[#71786e]">{detail}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Metric({
  label,
  value,
  caption,
  tone = "plain",
}: {
  label: string;
  value: string | number;
  caption?: string;
  tone?: "plain" | "green" | "amber" | "rust";
}) {
  const tones = {
    plain: "text-[#1d332b]",
    green: "text-[#23614d]",
    amber: "text-[#93621e]",
    rust: "text-[#a3523d]",
  };
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-[#70786d]">{label}</p>
      <p className={`mt-1 font-serif text-[1.75rem] font-semibold leading-none tracking-[-0.055em] ${tones[tone]}`}>{value}</p>
      {caption && <p className="mt-2 text-xs leading-4 text-[#85897f]">{caption}</p>}
    </div>
  );
}

export function QueryError({
  message = "This section couldn’t be loaded.",
  retry,
  busy,
}: {
  message?: string;
  retry: () => void;
  busy?: boolean;
}) {
  return (
    <div className="m-5 flex items-start gap-3 rounded-xl border border-[#e9c9bc] bg-[#fff5ef] p-4 text-sm text-[#754c3e]">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{message}</p>
        <button type="button" onClick={retry} disabled={busy} className="mt-2 inline-flex min-h-9 items-center gap-2 font-semibold text-[#84452f] underline decoration-[#c18b73] underline-offset-4 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          Try again
        </button>
      </div>
    </div>
  );
}

export function PanelSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-label="Loading section" className="space-y-4 px-5 py-6 sm:px-6">
      <div className="h-8 w-1/3 animate-pulse rounded-lg bg-[#eeeee6]" />
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <div className="h-9 w-9 animate-pulse rounded-xl bg-[#f0f0e9]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/5 animate-pulse rounded bg-[#eeeee6]" />
            <div className="h-2.5 w-3/5 animate-pulse rounded bg-[#f2f1ea]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TextLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[#315d4c] transition-colors hover:bg-[#eff3eb] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#557866] ${className}`}>
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}
