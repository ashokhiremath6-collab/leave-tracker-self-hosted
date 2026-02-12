import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Users, IndianRupee, Plus, Trash2, Edit2, Save, X, GraduationCap, Baby, Loader2 } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
  grossMonthlySalary: number;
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
}

interface SalaryChild {
  id: string;
  childName: string;
  schoolName: string;
  annualFees: number;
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
  const { toast } = useToast();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState<Record<string, number>>({});
  const [childForm, setChildForm] = useState({ childName: "", schoolName: "", annualFees: "" });
  const [showChildForm, setShowChildForm] = useState(false);
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [editChildForm, setEditChildForm] = useState({ childName: "", schoolName: "", annualFees: "" });
  const [customForm, setCustomForm] = useState({ componentName: "", monthlyAmount: "" });
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [editCustomForm, setEditCustomForm] = useState({ componentName: "", monthlyAmount: "" });

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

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
    queryKey: ["/api/salary-structure", activeEmployeeId],
    queryFn: async () => {
      const res = await fetch(`/t/${window.location.pathname.split('/')[2]}/api/salary-structure/${activeEmployeeId}`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch');
      return res.json();
    },
    enabled: !!activeEmployeeId,
  });

  const activeEmployee = isAdmin 
    ? employees.find(e => e.id === activeEmployeeId) 
    : myEmployee;

  const updateStructure = useMutation({
    mutationFn: async (data: Record<string, number>) => {
      return apiRequest("PUT", `/api/salary-structure/${activeEmployeeId}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      setIsEditing(false);
      toast({ title: "Salary structure updated" });
    },
    onError: () => {
      toast({ title: "Failed to update", variant: "destructive" });
    },
  });

  const addChild = useMutation({
    mutationFn: async (data: { childName: string; schoolName: string; annualFees: number }) => {
      return apiRequest("POST", `/api/salary-structure/${activeEmployeeId}/children`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      setChildForm({ childName: "", schoolName: "", annualFees: "" });
      setShowChildForm(false);
      toast({ title: "Child added" });
    },
    onError: () => {
      toast({ title: "Failed to add child", variant: "destructive" });
    },
  });

  const updateChild = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { childName: string; schoolName: string; annualFees: number } }) => {
      return apiRequest("PUT", `/api/salary-structure/children/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      setEditingChildId(null);
      toast({ title: "Child updated" });
    },
    onError: () => {
      toast({ title: "Failed to update child", variant: "destructive" });
    },
  });

  const deleteChild = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/salary-structure/children/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      toast({ title: "Child removed" });
    },
    onError: () => {
      toast({ title: "Failed to remove child", variant: "destructive" });
    },
  });

  const addCustom = useMutation({
    mutationFn: async (data: { componentName: string; monthlyAmount: number }) => {
      return apiRequest("POST", `/api/salary-structure/${activeEmployeeId}/custom-components`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      setCustomForm({ componentName: "", monthlyAmount: "" });
      setShowCustomForm(false);
      toast({ title: "Component added" });
    },
    onError: () => {
      toast({ title: "Failed to add component", variant: "destructive" });
    },
  });

  const updateCustom = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { componentName: string; monthlyAmount: number } }) => {
      return apiRequest("PUT", `/api/salary-structure/custom-components/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      setEditingCustomId(null);
      toast({ title: "Component updated" });
    },
    onError: () => {
      toast({ title: "Failed to update component", variant: "destructive" });
    },
  });

  const deleteCustom = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/salary-structure/custom-components/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/salary-structure", activeEmployeeId] });
      toast({ title: "Component removed" });
    },
    onError: () => {
      toast({ title: "Failed to remove component", variant: "destructive" });
    },
  });

  const startEditing = () => {
    const s = salaryData?.structure;
    setEditForm({
      basicSalary: s?.basicSalary ?? 0,
      railwayPass: s?.railwayPass ?? 0,
      dogWalkingFees: s?.dogWalkingFees ?? 0,
      carWashingFees: s?.carWashingFees ?? 0,
      otherActivityFees: s?.otherActivityFees ?? 0,
      medicalInsurance: s?.medicalInsurance ?? 0,
      uniforms: s?.uniforms ?? 0,
    });
    setIsEditing(true);
  };

  const structure = salaryData?.structure;
  const children = salaryData?.children || [];
  const customComponents = salaryData?.customComponents || [];

  const childrenMonthlyTotal = children.reduce((sum, c) => sum + (c.annualFees / 12), 0);
  const customMonthlyTotal = customComponents.reduce((sum, c) => sum + c.monthlyAmount, 0);

  const fixedTotal = FIXED_COMPONENTS.reduce((sum, comp) => {
    return sum + ((structure as any)?.[comp.key] ?? 0);
  }, 0);

  const grandTotal = fixedTotal + childrenMonthlyTotal + customMonthlyTotal;

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <IndianRupee className="h-6 w-6 text-green-600" />
        <h1 className="text-2xl font-bold dark:text-white">Salary Structure</h1>
      </div>

      {isAdmin && (
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2 dark:text-gray-300">Select Employee</label>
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
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
              <h2 className="text-lg font-semibold dark:text-white">{activeEmployee.name}</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400">{activeEmployee.email}</p>
            </div>
          )}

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
              {isAdmin && (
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
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    placeholder="Child Name"
                    value={childForm.childName}
                    onChange={(e) => setChildForm(p => ({ ...p, childName: e.target.value }))}
                    className="p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                  />
                  <input
                    placeholder="School Name"
                    value={childForm.schoolName}
                    onChange={(e) => setChildForm(p => ({ ...p, schoolName: e.target.value }))}
                    className="p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                  />
                  <input
                    type="number"
                    placeholder="Annual Fees"
                    value={childForm.annualFees}
                    onChange={(e) => setChildForm(p => ({ ...p, annualFees: e.target.value }))}
                    className="p-2 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                    min="0"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        if (!childForm.childName.trim()) return;
                        addChild.mutate({
                          childName: childForm.childName,
                          schoolName: childForm.schoolName,
                          annualFees: parseFloat(childForm.annualFees) || 0,
                        });
                      }}
                      disabled={addChild.isPending}
                      className="px-3 py-2 bg-purple-500 text-white rounded text-sm hover:bg-purple-600 disabled:opacity-50"
                    >
                      {addChild.isPending ? "Adding..." : "Add"}
                    </button>
                    <button
                      onClick={() => setShowChildForm(false)}
                      className="px-3 py-2 bg-gray-300 dark:bg-gray-600 rounded text-sm hover:bg-gray-400 dark:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}

            {children.length === 0 ? (
              <div className="p-6 text-center text-gray-500 dark:text-gray-400 text-sm">
                <Baby className="h-8 w-8 mx-auto mb-2 opacity-40" />
                No children records added yet
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="border-b dark:border-gray-600">
                    <th className="text-left p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Child Name</th>
                    <th className="text-left p-3 text-sm font-medium text-gray-600 dark:text-gray-300">School</th>
                    <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Annual Fees (₹)</th>
                    <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Monthly (₹)</th>
                    {isAdmin && <th className="text-right p-3 text-sm font-medium text-gray-600 dark:text-gray-300">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {children.map((child) => (
                    <tr key={child.id} className="border-b dark:border-gray-700 last:border-0">
                      {editingChildId === child.id ? (
                        <>
                          <td className="p-3">
                            <input
                              value={editChildForm.childName}
                              onChange={(e) => setEditChildForm(p => ({ ...p, childName: e.target.value }))}
                              className="w-full p-1.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              value={editChildForm.schoolName}
                              onChange={(e) => setEditChildForm(p => ({ ...p, schoolName: e.target.value }))}
                              className="w-full p-1.5 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              value={editChildForm.annualFees}
                              onChange={(e) => setEditChildForm(p => ({ ...p, annualFees: e.target.value }))}
                              className="w-24 p-1.5 text-right border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white text-sm"
                              min="0"
                            />
                          </td>
                          <td className="p-3 text-right text-sm dark:text-white">
                            {((parseFloat(editChildForm.annualFees) || 0) / 12).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => updateChild.mutate({
                                  id: child.id,
                                  data: {
                                    childName: editChildForm.childName,
                                    schoolName: editChildForm.schoolName,
                                    annualFees: parseFloat(editChildForm.annualFees) || 0,
                                  },
                                })}
                                disabled={updateChild.isPending}
                                className="p-1 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded"
                              >
                                <Save className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setEditingChildId(null)}
                                className="p-1 text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="p-3 text-sm dark:text-gray-200">{child.childName}</td>
                          <td className="p-3 text-sm text-gray-600 dark:text-gray-400">{child.schoolName || '-'}</td>
                          <td className="p-3 text-right text-sm dark:text-white">
                            {child.annualFees.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3 text-right text-sm font-medium dark:text-white">
                            {(child.annualFees / 12).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          {isAdmin && (
                            <td className="p-3 text-right">
                              <div className="flex justify-end gap-1">
                                <button
                                  onClick={() => {
                                    setEditingChildId(child.id);
                                    setEditChildForm({
                                      childName: child.childName,
                                      schoolName: child.schoolName,
                                      annualFees: String(child.annualFees),
                                    });
                                  }}
                                  className="p-1 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => {
                                    if (confirm(`Remove ${child.childName}?`)) {
                                      deleteChild.mutate(child.id);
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
                    <td colSpan={3} className="p-3 text-sm dark:text-gray-200">Subtotal (Children School Fees)</td>
                    <td className="p-3 text-right text-sm dark:text-white">
                      {childrenMonthlyTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    {isAdmin && <td></td>}
                  </tr>
                </tbody>
              </table>
            )}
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
        </div>
      )}
    </div>
  );
}
