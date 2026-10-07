import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { useTenant } from "../contexts/TenantContext";
import { HouseholdReturnBar, openedFromHousehold } from "../components/household/HouseholdReturnBar";
import { SalaryPaidCard } from "../components/salary/SalaryPaidCard";
import { SalaryMonthSummary } from "../components/salary/SalaryMonthSummary";
import { EmployeeJobRole } from "../components/salary/EmployeeJobRole";
import { useSalaryMonthSummary } from "../hooks/useSalaryPayment";
import { previousSalaryMonth } from "@shared/salary-payments";
import { Users, IndianRupee, Plus, Trash2, Edit2, Save, X, GraduationCap, Baby, Loader2, History, TrendingUp, TrendingDown } from "lucide-react";

interface SalaryRevision {
  id: string;
  previousSalary: number;
  newSalary: number;
  effectiveDate: string;
  notes: string | null;
  createdAt: string;
}

interface Employee {
  id: string;
  name: string;
  email: string;
  grossMonthlySalary: number;
  jobRole?: string | null;
}

interface SalaryStructureData {
  id?: string;
  basicSalary: number;
  railwayPass: number;
  dogWalkingFees: number;
  carWashingFees: number;
  otherActivityFees: number;
  medicalInsurance: number;
  uniforms: number;
  childrenExpenditure: number;
}

interface SalaryChild {
  id: string;
  childName: string;
}

interface SalaryCustomComponent {
  id: string;
  componentName: string;
  monthlyAmount: number;
}

interface SalaryResponse {
  structure: SalaryStructureData | null;
  children: SalaryChild[];
  customComponents: SalaryCustomComponent[];
}

const FIXED_COMPONENTS = [
  { key: "basicSalary", label: "Basic Salary" },
  { key: "railwayPass", label: "Railway Pass" },
  { key: "dogWalkingFees", label: "Dog Walking Fees" },
  { key: "carWashingFees", label: "Car Washing Fees" },
  { key: "otherActivityFees", label: "Other Activity Fees" },
  { key: "medicalInsurance", label: "Medical Insurance" },
  { key: "uniforms", label: "Uniforms" },
] as const;

export default function SalaryStructure() {
  const { user } = useAuth();
  const { tenantSlug, tenantPath } = useTenant();
  const searchParams = new URLSearchParams(window.location.search);
  const initialReportPeriod = (() => {
    const monthParam = searchParams.get("month");
    const yearParam = searchParams.get("year");
    const month = monthParam === null ? NaN : Number(monthParam);
    const year = yearParam === null ? NaN : Number(yearParam);
    if (Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(year) && year >= 1900 && year <= 2100) {
      return { month, year };
    }
    return previousSalaryMonth();
  })();
  const [reportMonth, setReportMonth] = useState(initialReportPeriod.month);
  const [reportYear, setReportYear] = useState(initialReportPeriod.year);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => searchParams.get("employeeId") || "");
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, number>>({});
  const [newChildName, setNewChildName] = useState("");
  const [showChildForm, setShowChildForm] = useState(false);
  const [customForm, setCustomForm] = useState({ componentName: "", monthlyAmount: "" });
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [showManualRevision, setShowManualRevision] = useState(false);
  const [manualRevForm, setManualRevForm] = useState({ previousSalary: '', newSalary: '', effectiveDate: '', notes: '' });
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [editCustomForm, setEditCustomForm] = useState({ componentName: "", monthlyAmount: "" });

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const monthSummary = useSalaryMonthSummary(reportMonth, reportYear, isAdmin);
  const invalidateSalaryPaymentQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["salary-payments", tenantSlug] });
    queryClient.invalidateQueries({ queryKey: ["household-expenses", tenantSlug] });
  };

  const { data: employees = [], isLoading: employeesLoading } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
    enabled: isAdmin,
  });

  const { data: myEmployee } = useQuery<Employee>({
    queryKey: ["/api/me/employee"],
    enabled: !isAdmin,
  });

  const activeEmployeeId = isAdmin ? selectedEmployeeId : (myEmployee?.id || "");

  const { data: salaryData, isLoading: salaryLoading } = useQuery<SalaryResponse>({
    queryKey: [`/api/salary-structure/${activeEmployeeId}`],
    enabled: !!activeEmployeeId,
  });

  const { data: salaryRevisions = [] } = useQuery<SalaryRevision[]>({
    queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`],
    enabled: !!activeEmployeeId,
  });

  const activeEmployee = isAdmin 
    ? employees.find(e => e.id === activeEmployeeId) 
    : myEmployee;

  const updateStructure = useMutation({
    mutationFn: async (data: Record<string, number>) => {
      return apiRequest(`/api/salary-structure/${activeEmployeeId}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      setIsEditing(false);
      alert("Salary structure updated");
    },
    onError: () => {
      alert("Failed to update salary structure");
    },
  });

  const addChild = useMutation({
    mutationFn: async (data: { childName: string }) => {
      return apiRequest(`/api/salary-structure/${activeEmployeeId}/children`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      setNewChildName("");
      setShowChildForm(false);
      alert("Child added");
    },
    onError: () => {
      alert("Failed to add child");
    },
  });

  const deleteChild = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/salary-structure/children/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      alert("Child removed");
    },
    onError: () => {
      alert("Failed to remove child");
    },
  });

  const addCustom = useMutation({
    mutationFn: async (data: { componentName: string; monthlyAmount: number }) => {
      return apiRequest(`/api/salary-structure/${activeEmployeeId}/custom-components`, {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      setCustomForm({ componentName: "", monthlyAmount: "" });
      setShowCustomForm(false);
      alert("Component added");
    },
    onError: () => {
      alert("Failed to add component");
    },
  });

  const updateCustom = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { componentName: string; monthlyAmount: number } }) => {
      return apiRequest(`/api/salary-structure/custom-components/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      setEditingCustomId(null);
      alert("Component updated");
    },
    onError: () => {
      alert("Failed to update component");
    },
  });

  const deleteCustom = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest(`/api/salary-structure/custom-components/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/salary-structure/${activeEmployeeId}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      alert("Component removed");
    },
    onError: () => {
      alert("Failed to remove component");
    },
  });

  const addManualRevision = useMutation({
    mutationFn: async (data: { previousSalary: number; newSalary: number; effectiveDate: string; notes: string }) => {
      return apiRequest(`/api/employees/${activeEmployeeId}/salary-revisions`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
      setShowManualRevision(false);
      setManualRevForm({ previousSalary: '', newSalary: '', effectiveDate: '', notes: '' });
      alert("Revision recorded");
    },
    onError: () => {
      alert("Failed to record revision");
    },
  });

  const deleteRevision = useMutation({
    mutationFn: async (revisionId: string) => {
      return apiRequest(`/api/salary-revisions/${revisionId}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${activeEmployeeId}/salary-revisions`] });
      invalidateSalaryPaymentQueries();
    },
    onError: () => {
      alert("Failed to delete revision");
    },
  });

  const startEditing = () => {
    const s = salaryData?.structure;
    setEditForm({
      basicSalary: s?.basicSalary ?? activeEmployee?.grossMonthlySalary ?? 0,
      railwayPass: s?.railwayPass ?? 0,
      dogWalkingFees: s?.dogWalkingFees ?? 0,
      carWashingFees: s?.carWashingFees ?? 0,
      otherActivityFees: s?.otherActivityFees ?? 0,
      medicalInsurance: s?.medicalInsurance ?? 0,
      uniforms: s?.uniforms ?? 0,
      childrenExpenditure: s?.childrenExpenditure ?? 0,
    });
    setIsEditing(true);
  };

  const structure = salaryData?.structure;
  const children = salaryData?.children || [];
  const customComponents = salaryData?.customComponents || [];

  const customMonthlyTotal = customComponents.reduce((sum, c) => sum + c.monthlyAmount, 0);

  const fixedTotal = FIXED_COMPONENTS.reduce((sum, comp) => {
    const val = isEditing ? (editForm[comp.key] ?? 0) : ((structure as any)?.[comp.key] ?? 0);
    return sum + val;
  }, 0);

  const childrenExpenditure = isEditing ? (editForm.childrenExpenditure ?? 0) : (structure?.childrenExpenditure ?? 0);
  const grandTotal = !structure && !isEditing
    ? (activeEmployee?.grossMonthlySalary ?? 0)
    : fixedTotal + childrenExpenditure + customMonthlyTotal;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto">
      {openedFromHousehold(window.location.search) && <HouseholdReturnBar href={tenantPath("/household-expenses")} />}
      <div className="flex items-center gap-3 mb-6">
        <IndianRupee className="h-6 w-6 text-green-600" />
        <h1 className="text-2xl font-bold dark:text-white">Salaries</h1>
      </div>

      {isAdmin && (
        <SalaryMonthSummary
          month={reportMonth}
          year={reportYear}
          onMonthChange={setReportMonth}
          onYearChange={setReportYear}
          query={monthSummary}
          employeeRoles={Object.fromEntries(employees.map(employee => [employee.id, employee.jobRole]))}
          initialUrlYear={initialReportPeriod.year > new Date().getFullYear() ? initialReportPeriod.year : undefined}
          onSelectEmployee={employeeId => {
            setSelectedEmployeeId(employeeId);
            setIsEditing(false);
          }}
        />
      )}

      {isAdmin && (
        <div className="mb-6 mt-8">
          <label className="block text-sm font-medium mb-2 dark:text-gray-300">Employee salary details</label>
          <p className="mb-2 text-sm text-gray-600 dark:text-gray-400">Choose an employee to view their current salary structure. Salary Paid opens for the reporting month selected above.</p>
          <select
            value={selectedEmployeeId}
            onChange={(e) => {
              setSelectedEmployeeId(e.target.value);
              setIsEditing(false);
            }}
            className="w-full md:w-80 p-2 border rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
          >
            <option value="">-- Select Employee --</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        </div>
      )}

      {isAdmin && activeEmployeeId && (
        <EmployeeJobRole
          key={activeEmployeeId}
          employeeId={activeEmployeeId}
          jobRole={activeEmployee?.jobRole}
        />
      )}

      {!activeEmployeeId && (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p>{isAdmin ? "Select an employee to view their salary structure" : "Loading your profile..."}</p>
        </div>
      )}

      {activeEmployeeId && salaryLoading && (
        <div className="text-center py-12">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-gray-400" />
          <p className="text-gray-500 mt-2">Loading salary structure...</p>
        </div>
      )}

      {activeEmployeeId && !salaryLoading && (
        <div className="space-y-6">
          {activeEmployee && (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold dark:text-white">{activeEmployee.name}</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400">{activeEmployee.email}</p>
                {!isAdmin && activeEmployee.jobRole && (
                  <p className="mt-1 text-sm font-medium text-gray-700 dark:text-gray-300">Role / work description: {activeEmployee.jobRole}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 dark:text-gray-400">Total Monthly Salary</p>
                <p className="text-xl font-bold text-green-700 dark:text-green-300">
                  ₹ {grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
          )}

          <SalaryPaidCard
            employeeId={activeEmployeeId}
            isAdmin={isAdmin}
            initialMonth={isAdmin ? reportMonth : searchParams.has("month") ? Number(searchParams.get("month")) : undefined}
            initialYear={isAdmin ? reportYear : searchParams.has("year") ? Number(searchParams.get("year")) : undefined}
            key={`${activeEmployeeId}-${reportMonth}-${reportYear}`}
          />

          {/* Fixed Salary Components */}
          <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/50 border-b dark:border-gray-600">
              <h3 className="font-semibold dark:text-white">Monthly Salary Components</h3>
              {isAdmin && !isEditing && (
                <button
                  onClick={startEditing}
                  className="flex items-center gap-1 px-3 py-1.5 text-sm bg-blue-500 text-white rounded-md hover:bg-blue-600"
                >
                  <Edit2 className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {isAdmin && isEditing && (
                <div className="flex gap-2">
                  <button
                    onClick={() => updateStructure.mutate(editForm)}
                    disabled={updateStructure.isPending}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-green-500 text-white rounded-md hover:bg-green-600 disabled:opacity-50"
                  >
                    {updateStructure.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
                  </button>
                  <button
                    onClick={() => setIsEditing(false)}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-gray-500 text-white rounded-md hover:bg-gray-600"
                  >
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                </div>
              )}
            </div>
            <table className="w-full">
              <thead>
                <tr className="border-b dark:border-gray-600">
                  <th className="text-left p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Component</th>
                  <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Monthly Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {FIXED_COMPONENTS.map((comp) => (
                  <tr key={comp.key} className="border-b dark:border-gray-700 last:border-0">
                    <td className="p-3 text-sm dark:text-gray-200">{comp.label}</td>
                    <td className="p-3 text-right">
                      {isEditing ? (
                        <input
                          type="number"
                          value={editForm[comp.key] ?? 0}
                          onChange={(e) => setEditForm(prev => ({ ...prev, [comp.key]: parseFloat(e.target.value) || 0 }))}
                          className="w-32 p-1.5 text-right border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                          min="0"
                          step="0.01"
                        />
                      ) : (
                        <span className="text-sm font-medium dark:text-white">
                          {((structure as any)?.[comp.key] ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                <tr className="bg-gray-50 dark:bg-gray-700/30 font-semibold">
                  <td className="p-3 text-sm dark:text-gray-200">Subtotal (Fixed)</td>
                  <td className="p-3 text-right text-sm dark:text-white">
                    {fixedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Children School Fees */}
          <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/50 border-b dark:border-gray-600">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-purple-600" />
                <h3 className="font-semibold dark:text-white">Children School Fees</h3>
              </div>
              {isAdmin && !showChildForm && (
                <button
                  onClick={() => setShowChildForm(true)}
                  className="flex items-center gap-1 px-3 py-1.5 text-sm bg-purple-500 text-white rounded-md hover:bg-purple-600"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Child
                </button>
              )}
            </div>

            {showChildForm && isAdmin && (
              <div className="p-4 bg-purple-50 dark:bg-purple-900/10 border-b dark:border-gray-600">
                <div className="flex gap-3 items-center">
                  <input
                    placeholder="Child Name"
                    value={newChildName}
                    onChange={(e) => setNewChildName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newChildName.trim()) {
                        addChild.mutate({ childName: newChildName.trim() });
                      }
                    }}
                    className="flex-1 p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                  />
                  <button
                    onClick={() => {
                      if (!newChildName.trim()) return;
                      addChild.mutate({ childName: newChildName.trim() });
                    }}
                    disabled={addChild.isPending || !newChildName.trim()}
                    className="px-3 py-2 bg-purple-500 text-white rounded text-sm hover:bg-purple-600 disabled:opacity-50"
                  >
                    {addChild.isPending ? "Adding..." : "Add"}
                  </button>
                  <button
                    onClick={() => { setShowChildForm(false); setNewChildName(""); }}
                    className="px-3 py-2 bg-gray-300 dark:bg-gray-600 rounded text-sm hover:bg-gray-400 dark:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="p-4">
              {children.length === 0 ? (
                <div className="text-center py-4 text-gray-500 dark:text-gray-400 text-sm">
                  <Baby className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No children added yet
                </div>
              ) : (
                <div className="space-y-2 mb-4">
                  {children.map((child, index) => (
                    <div key={child.id} className="flex items-center justify-between py-1.5 px-3 bg-purple-50 dark:bg-purple-900/10 rounded">
                      <span className="text-sm dark:text-gray-200">
                        {index + 1}. {child.childName}
                      </span>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            if (confirm(`Remove ${child.childName}?`)) {
                              deleteChild.mutate(child.id);
                            }
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t dark:border-gray-700">
                <span className="text-sm font-medium dark:text-gray-200">Total Monthly Children Expenditure</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={editForm.childrenExpenditure ?? 0}
                    onChange={(e) => setEditForm(prev => ({ ...prev, childrenExpenditure: parseFloat(e.target.value) || 0 }))}
                    className="w-32 p-1.5 text-right border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                    min="0"
                    step="0.01"
                  />
                ) : (
                  <span className="text-sm font-bold dark:text-white">
                    ₹ {childrenExpenditure.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Custom Components */}
          <div className="bg-white dark:bg-gray-800 border dark:border-gray-700 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/50 border-b dark:border-gray-600">
              <h3 className="font-semibold dark:text-white">Additional Components</h3>
              {isAdmin && (
                <button
                  onClick={() => setShowCustomForm(true)}
                  className="flex items-center gap-1 px-3 py-1.5 text-sm bg-teal-500 text-white rounded-md hover:bg-teal-600"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Component
                </button>
              )}
            </div>

            {showCustomForm && isAdmin && (
              <div className="p-4 bg-teal-50 dark:bg-teal-900/10 border-b dark:border-gray-600">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    placeholder="Component Name"
                    value={customForm.componentName}
                    onChange={(e) => setCustomForm(p => ({ ...p, componentName: e.target.value }))}
                    className="p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Monthly Amount"
                    value={customForm.monthlyAmount}
                    onChange={(e) => setCustomForm(p => ({ ...p, monthlyAmount: e.target.value }))}
                    className="p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                    min="0"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        if (!customForm.componentName.trim()) return;
                        addCustom.mutate({
                          componentName: customForm.componentName,
                          monthlyAmount: parseFloat(customForm.monthlyAmount) || 0,
                        });
                      }}
                      disabled={addCustom.isPending}
                      className="px-3 py-2 bg-teal-500 text-white rounded text-sm hover:bg-teal-600 disabled:opacity-50"
                    >
                      {addCustom.isPending ? "Adding..." : "Add"}
                    </button>
                    <button
                      onClick={() => setShowCustomForm(false)}
                      className="px-3 py-2 bg-gray-300 dark:bg-gray-600 rounded text-sm hover:bg-gray-400 dark:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {customComponents.length === 0 ? (
              <div className="p-6 text-center text-gray-500 dark:text-gray-400 text-sm">
                No additional components added yet
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b dark:border-gray-600">
                    <th className="text-left p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Component</th>
                    <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Monthly Amount (₹)</th>
                    {isAdmin && <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {customComponents.map((comp) => (
                    <tr key={comp.id} className="border-b dark:border-gray-700 last:border-0">
                      {editingCustomId === comp.id ? (
                        <>
                          <td className="p-3">
                            <input
                              value={editCustomForm.componentName}
                              onChange={(e) => setEditCustomForm(p => ({ ...p, componentName: e.target.value }))}
                              className="w-full p-1.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              value={editCustomForm.monthlyAmount}
                              onChange={(e) => setEditCustomForm(p => ({ ...p, monthlyAmount: e.target.value }))}
                              className="w-32 p-1.5 text-right border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                              min="0"
                            />
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => updateCustom.mutate({
                                  id: comp.id,
                                  data: {
                                    componentName: editCustomForm.componentName,
                                    monthlyAmount: parseFloat(editCustomForm.monthlyAmount) || 0,
                                  },
                                })}
                                disabled={updateCustom.isPending}
                                className="p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded"
                              >
                                <Save className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setEditingCustomId(null)}
                                className="p-1 text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="p-3 text-sm dark:text-gray-200">{comp.componentName}</td>
                          <td className="p-3 text-right text-sm font-medium dark:text-white">
                            {comp.monthlyAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          {isAdmin && (
                            <td className="p-3 text-right">
                              <div className="flex justify-end gap-1">
                                <button
                                  onClick={() => {
                                    setEditingCustomId(comp.id);
                                    setEditCustomForm({
                                      componentName: comp.componentName,
                                      monthlyAmount: String(comp.monthlyAmount),
                                    });
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm(`Remove ${comp.componentName}?`)) {
                                      deleteCustom.mutate(comp.id);
                                    }
                                  }}
                                  className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          )}
                        </>
                      )}
                    </tr>
                  ))}
                  <tr className="bg-gray-50 dark:bg-gray-700/30 font-semibold">
                    <td className="p-3 text-sm dark:text-gray-200">Subtotal (Additional)</td>
                    <td className="p-3 text-right text-sm dark:text-white">
                      {customMonthlyTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    {isAdmin && <td></td>}
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          {/* Grand Total */}
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-4">
            <div className="flex justify-between items-center">
              <span className="text-lg font-bold text-green-800 dark:text-green-300">Total Monthly Salary</span>
              <span className="text-2xl font-bold text-green-700 dark:text-green-300">
                ₹ {grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Salary Revision History — visible to all */}
          {activeEmployeeId && (
            <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
                  <History className="h-5 w-5 text-indigo-500" />
                  Salary Revision History
                </h3>
                {isAdmin && (
                  <button
                    onClick={() => setShowManualRevision(true)}
                    className="flex items-center gap-1 text-sm px-3 py-1.5 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    Add Entry
                  </button>
                )}
              </div>
              {salaryRevisions.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-4">
                  No salary revisions recorded yet. Changes to the salary structure are tracked automatically.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700 text-sm">
                    <thead>
                      <tr className="bg-gray-50 dark:bg-gray-700/40">
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Date</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Previous</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">New</th>
                        <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Change</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Notes</th>
                        {isAdmin && <th className="px-4 py-2 w-8"></th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {salaryRevisions.map((rev) => {
                        const diff = rev.newSalary - rev.previousSalary;
                        const pct = ((diff / rev.previousSalary) * 100).toFixed(1);
                        const isIncrease = diff > 0;
                        return (
                          <tr key={rev.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/20">
                            <td className="px-4 py-3 whitespace-nowrap text-gray-700 dark:text-gray-300">{rev.effectiveDate}</td>
                            <td className="px-4 py-3 whitespace-nowrap text-right text-gray-600 dark:text-gray-400">
                              ₹ {rev.previousSalary.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right font-medium text-gray-800 dark:text-gray-200">
                              ₹ {rev.newSalary.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right">
                              <span className={`inline-flex items-center gap-1 font-medium ${isIncrease ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                {isIncrease ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                                {isIncrease ? '+' : ''}₹ {Math.abs(diff).toLocaleString('en-IN')} ({isIncrease ? '+' : ''}{pct}%)
                              </span>
                            </td>
                            <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{rev.notes || '—'}</td>
                            {isAdmin && (
                              <td className="px-4 py-3 text-right">
                                <button
                                  onClick={() => {
                                    if (confirm('Delete this revision entry?')) {
                                      deleteRevision.mutate(rev.id);
                                    }
                                  }}
                                  className="text-gray-300 hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400 transition-colors"
                                  title="Delete"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Manual Revision Dialog */}
      {showManualRevision && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Add Salary Revision Entry</h3>
              <button onClick={() => setShowManualRevision(false)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Previous Salary (₹)</label>
                <input
                  type="number"
                  value={manualRevForm.previousSalary}
                  onChange={(e) => setManualRevForm(f => ({ ...f, previousSalary: e.target.value }))}
                  placeholder="e.g. 87500"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">New Salary (₹)</label>
                <input
                  type="number"
                  value={manualRevForm.newSalary}
                  onChange={(e) => setManualRevForm(f => ({ ...f, newSalary: e.target.value }))}
                  placeholder="e.g. 93500"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Effective Date</label>
                <input
                  type="date"
                  value={manualRevForm.effectiveDate}
                  onChange={(e) => setManualRevForm(f => ({ ...f, effectiveDate: e.target.value }))}
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Notes (optional)</label>
                <input
                  type="text"
                  value={manualRevForm.notes}
                  onChange={(e) => setManualRevForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="e.g. Annual increment"
                  className="w-full border border-gray-300 dark:border-gray-600 rounded-md px-3 py-2 text-sm dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowManualRevision(false)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  // Convert YYYY-MM-DD → DD/MM/YYYY for storage
                  const [yyyy, mm, dd] = manualRevForm.effectiveDate.split('-');
                  const formattedDate = `${dd}/${mm}/${yyyy}`;
                  addManualRevision.mutate({
                    previousSalary: Number(manualRevForm.previousSalary),
                    newSalary: Number(manualRevForm.newSalary),
                    effectiveDate: formattedDate,
                    notes: manualRevForm.notes,
                  });
                }}
                disabled={addManualRevision.isPending || !manualRevForm.previousSalary || !manualRevForm.newSalary || !manualRevForm.effectiveDate}
                className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
              >
                {addManualRevision.isPending ? "Saving..." : "Save Revision"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
