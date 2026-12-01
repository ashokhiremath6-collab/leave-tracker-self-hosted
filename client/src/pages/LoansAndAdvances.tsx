import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { useTenant } from "../contexts/TenantContext";
import { HouseholdReturnBar, openedFromHousehold } from "../components/household/HouseholdReturnBar";
import { Users, DollarSign, Plus, Minus, Calendar, Receipt, RefreshCw, Trash2 } from "lucide-react";
import { Link } from "wouter";
import { LoansSummary } from "../components/loans/LoansSummary";
import type { LoansSummaryData } from "@shared/loans-summary";

interface Employee {
  id: string;
  name: string;
  email: string;
  grossMonthlySalary: number;
}

interface LoanAccount {
  id: string;
  employeeId: string;
  openingBalance: number;
  openingBalanceDate: string;
  monthlyDeduction: number;
  currentBalance: number;
}

interface LoanTransaction {
  id: string;
  employeeId: string;
  date: string;
  type: string;
  amount: number;
  description?: string;
  salaryPaid?: number;
  balanceAfter: number;
}

export default function LoansAndAdvances() {
  const { user } = useAuth();
  const { tenantPath, tenantSlug } = useTenant();
  const householdReturn = openedFromHousehold(window.location.search)
    ? <HouseholdReturnBar href={tenantPath("/household-expenses")} />
    : null;
  const currentIndiaPeriod = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(new Date()).split("-");
  const salaryPageQuery = new URLSearchParams({
    employeeId: new URLSearchParams(window.location.search).get("employeeId") || "",
    month: String(Number(currentIndiaPeriod[1])),
    year: currentIndiaPeriod[0],
    ...(openedFromHousehold(window.location.search) ? { from: "household-expenses" } : {}),
  });
  const salaryPageHref = tenantPath(`/salary-structure?${salaryPageQuery.toString()}`);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => new URLSearchParams(window.location.search).get("employeeId") || "");
  const [activeTab, setActiveTab] = useState<'account' | 'transactions'>("transactions");
  
  // Form states
  const [accountForm, setAccountForm] = useState({
    openingBalance: "",
    openingBalanceDate: "",
    monthlyDeduction: "",
  });
  
  const [transactionForm, setTransactionForm] = useState({
    type: "loan",
    amount: "",
    date: "",
    description: "",
  });
  
  const [monthlyDeductionAmount, setMonthlyDeductionAmount] = useState("");
  const [openingBalanceForm, setOpeningBalanceForm] = useState({
    openingBalance: "",
    openingBalanceDate: "",
  });

  // Fetch all employees (for admin dropdown)
  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["/api/employees", tenantSlug],
    queryFn: () => apiRequest("/api/employees"),
    enabled: user?.role === "admin" || user?.role === "super_admin",
  });

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const loansSummaryQuery = useQuery<LoansSummaryData>({
    queryKey: ["loans-summary", tenantSlug],
    queryFn: () => apiRequest("/api/loans/summary"),
    enabled: isAdmin,
    staleTime: 0,
  });
  const refreshSummary = () => {
    queryClient.invalidateQueries({ queryKey: ["loans-summary", tenantSlug] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-overview", tenantSlug] });
  };
  const employeeOptions = loansSummaryQuery.data
    ? loansSummaryQuery.data.rows.map(row => ({ id: row.employeeId, name: row.name }))
    : employees;

  // Fetch logged-in user's employee profile (for non-admins)
  const { data: myEmployee, isLoading: myEmployeeLoading } = useQuery<Employee>({
    queryKey: ["/api/me/employee", tenantSlug],
    queryFn: () => apiRequest("/api/me/employee"),
    enabled: !isAdmin,
  });

  // For employees, use their own employee ID; for admins, use selected
  const activeEmployeeId = isAdmin ? selectedEmployeeId : (myEmployee?.id || "");

  // Fetch loan account for active employee
  const { data: loanAccount, isLoading: accountLoading, isError: accountError } = useQuery<LoanAccount>({
    queryKey: [`/api/loans/account/${activeEmployeeId}`, tenantSlug],
    queryFn: () => apiRequest(`/api/loans/account/${activeEmployeeId}`),
    enabled: !!activeEmployeeId,
  });

  // Fetch transactions for active employee
  const { data: transactions = [], isLoading: transactionsLoading, isError: transactionsError } = useQuery<LoanTransaction[]>({
    queryKey: [`/api/loans/transactions/${activeEmployeeId}`, tenantSlug],
    queryFn: () => apiRequest(`/api/loans/transactions/${activeEmployeeId}`),
    enabled: !!activeEmployeeId && !!loanAccount,
  });

  useEffect(() => {
    const transactionId = new URLSearchParams(window.location.search).get("transactionId");
    if (transactionId && !transactionsLoading && activeTab === "transactions") {
      document.getElementById(`loan-transaction-${transactionId}`)?.scrollIntoView({ block: "center" });
    }
  }, [transactions, transactionsLoading, activeTab]);

  // Get the active employee info
  const activeEmployee = isAdmin 
    ? employeeOptions.find((emp) => emp.id === activeEmployeeId)
    : myEmployee;

  useEffect(() => {
    setActiveTab("transactions");
  }, [activeEmployeeId, tenantSlug]);

  // Create loan account mutation
  const createAccount = useMutation({
    mutationFn: (data: any) => apiRequest("/api/loans/account", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${activeEmployeeId}`] });
      setAccountForm({ openingBalance: "", openingBalanceDate: "", monthlyDeduction: "" });
    },
  });

  // Create transaction mutation
  const createTransaction = useMutation({
    mutationFn: (data: any) => apiRequest("/api/loans/transaction", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/loans/transactions/${activeEmployeeId}`] });
      setTransactionForm({ type: "loan", amount: "", date: "", description: "" });
    },
  });

  // Update monthly deduction mutation
  const updateMonthlyDeduction = useMutation({
    mutationFn: (data: any) => apiRequest(`/api/loans/account/${activeEmployeeId}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${activeEmployeeId}`] });
      setMonthlyDeductionAmount("");
      alert("Monthly deduction updated successfully");
    },
    onError: (error: any) => {
      alert(`Failed to update monthly deduction: ${error.message || 'Unknown error'}`);
    },
  });

  // Update opening balance mutation (super admin only)
  const updateOpeningBalance = useMutation({
    mutationFn: (data: { openingBalance: number; openingBalanceDate?: string; employeeId: string }) => {
      return apiRequest(`/api/loans/account/${data.employeeId}`, {
        method: "PUT",
        body: JSON.stringify({ openingBalance: data.openingBalance, openingBalanceDate: data.openingBalanceDate }),
      });
    },
    onSuccess: (_, variables) => {
      refreshSummary();
      queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${variables.employeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/loans/transactions/${variables.employeeId}`] });
      setOpeningBalanceForm({ openingBalance: "", openingBalanceDate: "" });
      alert("Opening balance updated successfully");
    },
    onError: (error: any) => {
      alert(`Failed to update opening balance: ${error.message || 'Unknown error'}`);
    },
  });

  // Process monthly deductions mutation (super admin only)
  const processDeductions = useMutation({
    mutationFn: () => apiRequest("/api/loans/process-monthly-deductions", {
      method: "POST",
    }),
    onSuccess: (data: any) => {
      refreshSummary();
      // Invalidate all loan-related queries
      queryClient.invalidateQueries({ queryKey: ["/api/loans"] });
      if (activeEmployeeId) {
        queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${activeEmployeeId}`] });
        queryClient.invalidateQueries({ queryKey: [`/api/loans/transactions/${activeEmployeeId}`] });
      }
      alert(`Monthly deductions processed: ${data.processed} accounts updated`);
    },
    onError: (error: any) => {
      alert(`Failed to process deductions: ${error.message || 'Unknown error'}`);
    },
  });

  const deleteTransaction = useMutation({
    mutationFn: (transactionId: string) => apiRequest(`/api/loans/transaction/${transactionId}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      refreshSummary();
      if (activeEmployeeId) {
        queryClient.invalidateQueries({ queryKey: [`/api/loans/account/${activeEmployeeId}`] });
        queryClient.invalidateQueries({ queryKey: [`/api/loans/transactions/${activeEmployeeId}`] });
      }
    },
    onError: (error: any) => {
      alert(`Failed to delete transaction: ${error.message || 'Unknown error'}`);
    },
  });

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployeeId) return;

    // Convert date from YYYY-MM-DD to DD/MM/YYYY
    const [year, month, day] = accountForm.openingBalanceDate.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    createAccount.mutate({
      employeeId: activeEmployeeId,
      openingBalance: parseFloat(accountForm.openingBalance),
      openingBalanceDate: formattedDate,
      monthlyDeduction: parseFloat(accountForm.monthlyDeduction || "0"),
    });
  };

  const handleCreateTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployeeId) return;

    // Convert date from YYYY-MM-DD to DD/MM/YYYY
    const [year, month, day] = transactionForm.date.split('-');
    const formattedDate = `${day}/${month}/${year}`;

    // Calculate amount based on transaction type
    let amount = parseFloat(transactionForm.amount);
    if (transactionForm.type === 'monthly_deduction' || 
        transactionForm.type === 'manual_deduction' || 
        transactionForm.type === 'salary_payment') {
      amount = -Math.abs(amount); // Make negative for deductions
    }

    const transactionData: any = {
      employeeId: activeEmployeeId,
      date: formattedDate,
      type: transactionForm.type,
      amount: amount,
      description: transactionForm.description || undefined,
    };

    createTransaction.mutate(transactionData);
  };

  const handleUpdateMonthlyDeduction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployeeId || !monthlyDeductionAmount) return;

    updateMonthlyDeduction.mutate({
      monthlyDeduction: parseFloat(monthlyDeductionAmount),
    });
  };

  const handleUpdateOpeningBalance = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!activeEmployeeId) {
      alert('Please select an employee first');
      return;
    }
    if (!openingBalanceForm.openingBalance) {
      alert('Please enter a new opening balance');
      return;
    }

    const updateData: { openingBalance: number; openingBalanceDate?: string; employeeId: string } = {
      openingBalance: parseFloat(openingBalanceForm.openingBalance),
      employeeId: activeEmployeeId,
    };

    if (openingBalanceForm.openingBalanceDate) {
      const [year, month, day] = openingBalanceForm.openingBalanceDate.split('-');
      updateData.openingBalanceDate = `${day}/${month}/${year}`;
    }

    updateOpeningBalance.mutate(updateData);
  };

  const getTransactionTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      opening_balance: "Opening Balance",
      loan: "Loan",
      advance: "Advance",
      monthly_deduction: "Monthly Deduction",
      manual_deduction: "Manual Deduction",
      salary_payment: "Salary-linked loan recovery",
    };
    return labels[type] || type;
  };

  const getTransactionTypeColor = (type: string) => {
    if (type === 'loan' || type === 'advance') return 'text-red-600';
    if (type === 'monthly_deduction' || type === 'manual_deduction' || type === 'salary_payment') return 'text-green-600';
    return 'text-gray-600';
  };

  // For non-admins: wait for employee profile to load
  if (!isAdmin && myEmployeeLoading) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900" data-testid="text-page-title">Loans &amp; Advances</h1>
        <div className="flex justify-center items-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        </div>
      </div>
    );
  }

  // For non-admins without employee profile
  if (!isAdmin && !myEmployee) {
    return (
      <div className="space-y-6">
        <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900" data-testid="text-page-title">Loans &amp; Advances</h1>
        <div className="text-center py-12">
          <p className="text-gray-600">Your user account is not linked to an employee profile. Please ask an admin to link your account.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="border-l-4 border-purple-700 pl-4 text-3xl font-bold text-gray-900" data-testid="text-page-title">Loans &amp; Advances</h1>
      {householdReturn}
      {isAdmin && (
        <LoansSummary
          data={loansSummaryQuery.data}
          isLoading={loansSummaryQuery.isLoading}
          isError={loansSummaryQuery.isError}
          isFetching={loansSummaryQuery.isFetching}
          onRetry={() => { void loansSummaryQuery.refetch(); }}
          onSelectEmployee={(id) => {
            setSelectedEmployeeId(id);
            setActiveTab("account");
            document.getElementById("employeeSelect")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          selectedEmployeeId={selectedEmployeeId}
        />
      )}
      {/* Employee Selector and Actions - Only for Admins */}
      {isAdmin && (
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex flex-col md:flex-row md:items-end gap-4">
            <div className="flex-1">
              <label htmlFor="employeeSelect" className="block text-sm font-medium text-gray-700 mb-2">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  <span>Select Employee</span>
                </div>
              </label>
              <select
                id="employeeSelect"
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                data-testid="select-employee"
              >
                <option value="">Select an employee...</option>
                {employeeOptions.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
            
            {/* Process Monthly Deductions Button - Super Admin Only */}
            {user?.role === 'super_admin' && (
              <button
                onClick={() => {
                  if (confirm('This will process monthly deductions for ALL employees with loan accounts. Continue?')) {
                    processDeductions.mutate();
                  }
                }}
                disabled={processDeductions.isPending}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                data-testid="button-process-deductions"
              >
                <RefreshCw className={`h-4 w-4 ${processDeductions.isPending ? 'animate-spin' : ''}`} />
                {processDeductions.isPending ? 'Processing...' : 'Run Monthly Deductions'}
              </button>
            )}
          </div>
        </div>
      )}

      {activeEmployee && (
        <>
          {accountError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">Could not load this employee's loan account. Please try again.</p>}
          {/* Header with Account Summary */}
          {loanAccount && (
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-lg shadow-lg p-6 text-white">
              <div className="flex items-center justify-between mb-4">
                <div className="bg-white/20 px-3 py-1 rounded-full">
                  <p className="text-sm font-medium">{activeEmployee.name}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white/10 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <DollarSign className="h-5 w-5" />
                    <span className="text-sm font-medium">Opening Balance</span>
                  </div>
                  <p className="text-2xl font-bold" data-testid="text-opening-balance">₹{loanAccount.openingBalance.toFixed(2)}</p>
                  <p className="text-xs text-white/70 mt-1">{loanAccount.openingBalanceDate}</p>
                </div>
                <div className="bg-white/10 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className="h-5 w-5" />
                    <span className="text-sm font-medium">Monthly Deduction</span>
                  </div>
                  <p className="text-2xl font-bold" data-testid="text-monthly-deduction">₹{loanAccount.monthlyDeduction.toFixed(2)}</p>
                </div>
                <div className="bg-white/10 rounded-lg p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Receipt className="h-5 w-5" />
                    <span className="text-sm font-medium">Current Balance</span>
                  </div>
                  <p className="text-2xl font-bold" data-testid="text-current-balance">₹{loanAccount.currentBalance.toFixed(2)}</p>
                </div>
              </div>
            </div>
          )}

          {/* Tab Navigation */}
          {loanAccount && (
            <div className="bg-white shadow rounded-lg">
              <div className="border-b border-gray-200">
                <nav className="flex -mb-px">
                  {isAdmin && (
                    <button
                      onClick={() => setActiveTab('account')}
                      className={`px-6 py-3 border-b-2 font-medium text-sm ${
                        activeTab === 'account'
                          ? 'border-purple-500 text-purple-600'
                          : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                      }`}
                      data-testid="tab-account"
                    >
                      Manage Account
                    </button>
                  )}
                  <button
                    onClick={() => setActiveTab('transactions')}
                    className={`px-6 py-3 border-b-2 font-medium text-sm ${
                      activeTab === 'transactions' || !isAdmin
                        ? 'border-purple-500 text-purple-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }`}
                    data-testid="tab-transactions"
                  >
                    Loan History
                  </button>
                </nav>
              </div>

              <div className="p-6">
                {isAdmin && activeTab === 'account' && (
                  <div className="space-y-6">
                    {/* Edit Opening Balance - Super Admin Only */}
                    {user?.role === 'super_admin' && (
                      <div className="border border-orange-200 bg-orange-50 rounded-lg p-4">
                        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                          <span className="text-orange-600">⚠️</span>
                          Edit Opening Balance (Super Admin Only)
                        </h3>
                        <form onSubmit={handleUpdateOpeningBalance} className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label htmlFor="editOpeningBalance" className="block text-sm font-medium text-gray-700 mb-1">
                                New Opening Balance
                              </label>
                              <input
                                id="editOpeningBalance"
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                value={openingBalanceForm.openingBalance}
                                onChange={(e) => {
                                  console.log('[DEBUG] Opening balance input changed:', e.target.value);
                                  setOpeningBalanceForm({ ...openingBalanceForm, openingBalance: e.target.value });
                                }}
                                placeholder={`Current: ₹${loanAccount?.openingBalance.toFixed(2) || '0.00'}`}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent bg-white"
                                style={{ pointerEvents: 'auto', opacity: 1 }}
                                data-testid="input-edit-opening-balance"
                              />
                            </div>
                            <div>
                              <label htmlFor="editOpeningBalanceDate" className="block text-sm font-medium text-gray-700 mb-1">
                                New Opening Date (optional)
                              </label>
                              <input
                                id="editOpeningBalanceDate"
                                type="date"
                                value={openingBalanceForm.openingBalanceDate}
                                onChange={(e) => setOpeningBalanceForm({ ...openingBalanceForm, openingBalanceDate: e.target.value })}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                                data-testid="input-edit-opening-balance-date"
                              />
                              <p className="text-xs text-gray-500 mt-1">Current: {loanAccount?.openingBalanceDate || 'N/A'}</p>
                            </div>
                          </div>
                          <button
                            type="submit"
                            disabled={updateOpeningBalance.isPending || !openingBalanceForm.openingBalance}
                            className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {updateOpeningBalance.isPending ? 'Updating...' : 'Update Opening Balance'}
                          </button>
                        </form>
                      </div>
                    )}

                    {/* Update Monthly Deduction */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">Update Monthly Deduction</h3>
                      <form onSubmit={handleUpdateMonthlyDeduction} className="flex gap-4">
                        <input
                          type="number"
                          step="0.01"
                          value={monthlyDeductionAmount}
                          onChange={(e) => setMonthlyDeductionAmount(e.target.value)}
                          placeholder="Enter amount"
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                          data-testid="input-monthly-deduction"
                        />
                        <button
                          type="submit"
                          disabled={updateMonthlyDeduction.isPending || !monthlyDeductionAmount}
                          className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          data-testid="button-update-monthly-deduction"
                        >
                          {updateMonthlyDeduction.isPending ? 'Updating...' : 'Update'}
                        </button>
                      </form>
                    </div>

                    {/* Add Transaction Form */}
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-4">Add Transaction</h3>
                      <p className="mb-4 text-sm text-gray-600">Manage actual Salary Paid amounts on the <Link href={salaryPageHref} className="font-semibold text-teal-800 underline decoration-teal-400 underline-offset-2">Salary page</Link>. Salary Payment transactions below remain for loan recovery only.</p>
                      <form onSubmit={handleCreateTransaction} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label htmlFor="transactionType" className="block text-sm font-medium text-gray-700 mb-1">
                              Transaction Type
                            </label>
                            <select
                              id="transactionType"
                              value={transactionForm.type}
                              onChange={(e) => setTransactionForm({ ...transactionForm, type: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              data-testid="select-transaction-type"
                            >
                              <option value="loan">New Loan</option>
                              <option value="advance">New Advance</option>
                              <option value="manual_deduction">Manual Deduction</option>
                              <option value="salary_payment">Salary-linked loan recovery</option>
                            </select>
                            {transactionForm.type === "salary_payment" && <p className="mt-2 text-xs leading-5 text-gray-600">Use this transaction for loan recovery only. Manage the actual salary paid amount on the <Link href={salaryPageHref} className="font-semibold text-teal-800 underline decoration-teal-400 underline-offset-2">Salary page</Link>.</p>}
                          </div>

                          <div>
                            <label htmlFor="transactionDate" className="block text-sm font-medium text-gray-700 mb-1">
                              Date
                            </label>
                            <input
                              id="transactionDate"
                              type="date"
                              value={transactionForm.date}
                              onChange={(e) => setTransactionForm({ ...transactionForm, date: e.target.value })}
                              required
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              data-testid="input-transaction-date"
                            />
                          </div>

                          <div>
                            <label htmlFor="transactionAmount" className="block text-sm font-medium text-gray-700 mb-1">
                              Amount
                            </label>
                            <input
                              id="transactionAmount"
                              type="number"
                              step="0.01"
                              value={transactionForm.amount}
                              onChange={(e) => setTransactionForm({ ...transactionForm, amount: e.target.value })}
                              required
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              data-testid="input-transaction-amount"
                            />
                          </div>

                          <div className="md:col-span-2">
                            <label htmlFor="transactionDescription" className="block text-sm font-medium text-gray-700 mb-1">
                              Description (Optional)
                            </label>
                            <input
                              id="transactionDescription"
                              type="text"
                              value={transactionForm.description}
                              onChange={(e) => setTransactionForm({ ...transactionForm, description: e.target.value })}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                              data-testid="input-transaction-description"
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={createTransaction.isPending}
                          className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                          data-testid="button-add-transaction"
                        >
                          {transactionForm.type === 'loan' || transactionForm.type === 'advance' ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                          Add Transaction
                        </button>
                      </form>
                    </div>
                  </div>
                )}

                {(activeTab === 'transactions' || !isAdmin) && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Loan History — {activeEmployee.name}</h3>
                    <p className="mb-4 text-sm text-gray-600">Only {activeEmployee.name}'s opening balance, loans, advances and repayments are shown here.</p>
                    {transactionsError ? (
                      <p role="alert" className="text-red-700">Could not load this employee's loan history. Please try again.</p>
                    ) : transactionsLoading ? (
                      <div className="flex justify-center py-8">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
                      </div>
                    ) : transactions.length === 0 ? (
                      <p className="text-gray-500 text-center py-8">No loan transactions recorded for {activeEmployee.name}.</p>
                    ) : (
                      <div className="space-y-3">
                        {transactions.map((txn) => (
                          <div key={txn.id} id={`loan-transaction-${txn.id}`} className={`flex items-center justify-between p-4 rounded-lg ${new URLSearchParams(window.location.search).get("transactionId") === txn.id ? "ring-2 ring-blue-400 bg-blue-50" : "bg-gray-50"}`} data-testid={`transaction-${txn.id}`}>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-gray-900">{getTransactionTypeLabel(txn.type)}</span>
                                <span className="text-sm text-gray-500">{txn.date}</span>
                              </div>
                              {txn.description && (
                                <p className="text-sm text-gray-600 mt-1">{txn.description}</p>
                              )}
                              {txn.salaryPaid && (
                                <p className="text-sm text-gray-600 mt-1">Salary Paid: ₹{txn.salaryPaid.toFixed(2)}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <p className={`text-lg font-semibold ${getTransactionTypeColor(txn.type)}`}>
                                  {txn.amount >= 0 ? '+' : ''}₹{txn.amount.toFixed(2)}
                                </p>
                                <p className="text-sm text-gray-500">Balance: ₹{txn.balanceAfter.toFixed(2)}</p>
                              </div>
                              {isAdmin && (
                                <button
                                  onClick={() => {
                                    if (confirm('Are you sure you want to delete this transaction? The account balance will be adjusted.')) {
                                      deleteTransaction.mutate(txn.id);
                                    }
                                  }}
                                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded"
                                  title="Delete transaction"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Create Account Form (shown only if no account exists and user is admin) */}
          {!loanAccount && !accountLoading && !accountError && isAdmin && (
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Create Loan Account</h2>
              <form onSubmit={handleCreateAccount} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="openingBalance" className="block text-sm font-medium text-gray-700 mb-1">
                      Opening Balance
                    </label>
                    <input
                      id="openingBalance"
                      type="number"
                      step="0.01"
                      value={accountForm.openingBalance}
                      onChange={(e) => setAccountForm({ ...accountForm, openingBalance: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      data-testid="input-opening-balance"
                    />
                  </div>

                  <div>
                    <label htmlFor="openingBalanceDate" className="block text-sm font-medium text-gray-700 mb-1">
                      As of Date
                    </label>
                    <input
                      id="openingBalanceDate"
                      type="date"
                      value={accountForm.openingBalanceDate}
                      onChange={(e) => setAccountForm({ ...accountForm, openingBalanceDate: e.target.value })}
                      required
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      data-testid="input-opening-balance-date"
                    />
                  </div>

                  <div>
                    <label htmlFor="monthlyDeduction" className="block text-sm font-medium text-gray-700 mb-1">
                      Monthly Deduction (Optional)
                    </label>
                    <input
                      id="monthlyDeduction"
                      type="number"
                      step="0.01"
                      value={accountForm.monthlyDeduction}
                      onChange={(e) => setAccountForm({ ...accountForm, monthlyDeduction: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      data-testid="input-account-monthly-deduction"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={createAccount.isPending}
                  className="w-full px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  data-testid="button-create-account"
                >
                  Create Loan Account
                </button>
              </form>
            </div>
          )}

          {accountLoading && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
            </div>
          )}

          {/* Message for employees with no loan account */}
          {!loanAccount && !accountLoading && !accountError && !isAdmin && (
            <div className="bg-white shadow rounded-lg p-6 text-center">
              <p className="text-gray-600">You don't have any loan or advance records.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
