import { fromPaisa, toPaisa } from "./household-expenses";

export interface LoansSummaryData {
  outstandingTotal: string;
  accountCount: number;
  rows: {
    employeeId: string;
    name: string;
    jobRole: string | null;
    active: boolean;
    account: null | {
      id: string;
      openingBalance: string;
      openingBalanceDate: string;
      monthlyDeduction: string;
      currentBalance: string;
    };
  }[];
}

type SummaryEmployee = { id: string; name: string; jobRole?: string | null; active: boolean };
type SummaryAccount = { id: string; employeeId: string; openingBalance: number; openingBalanceDate: string; monthlyDeduction: number; currentBalance: number };
const money = (value: number) => {
  if (!Number.isFinite(value)) throw new Error("Invalid loan account amount");
  return value.toFixed(2);
};

export function loansSummary(employees: SummaryEmployee[], accounts: SummaryAccount[]): LoansSummaryData {
  const byEmployee = new Map(accounts.map(account => [account.employeeId, account]));
  const rows = [...employees].sort((a, b) => a.name.localeCompare(b.name)).map(employee => {
    const account = byEmployee.get(employee.id);
    return {
      employeeId: employee.id, name: employee.name, jobRole: employee.jobRole || null, active: employee.active,
      account: account ? {
        id: account.id, openingBalance: money(account.openingBalance), openingBalanceDate: account.openingBalanceDate,
        monthlyDeduction: money(account.monthlyDeduction), currentBalance: money(account.currentBalance),
      } : null,
    };
  });
  return {
    rows,
    accountCount: rows.filter(row => row.account).length,
    outstandingTotal: fromPaisa(rows.reduce((total, row) =>
      total + (row.account && Number(row.account.currentBalance) > 0 ? toPaisa(row.account.currentBalance) : BigInt(0)), BigInt(0))),
  };
}
