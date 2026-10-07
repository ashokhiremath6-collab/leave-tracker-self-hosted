import React from "react";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";

export function householdDetailPath(record: { employeeId: string; id: string }) {
  return `/loans?employeeId=${encodeURIComponent(record.employeeId)}&transactionId=${encodeURIComponent(record.id)}&from=household-expenses`;
}

export function householdSalaryPath(record: { employeeId: string }, period: { month: number; year: number }) {
  return `/salary-structure?employeeId=${encodeURIComponent(record.employeeId)}&month=${period.month}&year=${period.year}&from=household-expenses`;
}

export function openedFromHousehold(search: string) {
  return new URLSearchParams(search).get("from") === "household-expenses";
}

export function HouseholdReturnBar({ href }: { href: string }) {
  return <nav aria-label="Return to household expenses" className="sticky top-0 z-30 mb-4 border-b border-slate-200 bg-[#f8fafc] py-2">
    <Link href={href} className="flex min-h-11 w-fit items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-700">
      <ArrowLeft size={18} aria-hidden="true" /> Back to Household Expenses
    </Link>
  </nav>;
}
