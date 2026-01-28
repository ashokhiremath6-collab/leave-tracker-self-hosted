import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, AlertTriangle, Calendar, Clock } from "lucide-react";

interface Employee {
  id: string;
  name: string;
  email: string;
}

interface Penalty {
  id: string;
  employeeId: string;
  penaltyType: string;
  penaltyDate: string;
  originalLeaveEndDate: string | null;
  actualReturnDate: string | null;
  overstayDays: number | null;
  penaltyDays: number;
  notes: string | null;
  createdAt: string;
}

export default function Penalties() {
  const { user } = useAuth();
  const [penaltyType, setPenaltyType] = useState<"late_intimation" | "overstay">("late_intimation");
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [formData, setFormData] = useState({
    penaltyDate: "",
    originalLeaveEndDate: "",
    actualReturnDate: "",
    notes: "",
  });
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const { data: employees = [], isLoading: employeesLoading } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
    enabled: isAdmin,
  });

  // Admins see all penalties, employees see only their own
  const { data: penalties = [], isLoading: penaltiesLoading } = useQuery<Penalty[]>({
    queryKey: isAdmin ? ["/api/penalties"] : ["/api/penalties/my"],
  });

  const createPenalty = useMutation({
    mutationFn: (data: any) => apiRequest("/api/penalties", {
      method: "POST",
      body: JSON.stringify(data),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/penalties"] });
      setFormData({ penaltyDate: "", originalLeaveEndDate: "", actualReturnDate: "", notes: "" });
      setSelectedEmployeeId("");
      alert("Penalty recorded successfully!");
    },
    onError: (error: Error) => {
      console.error("Failed to create penalty:", error);
      alert(`Failed to record penalty: ${error.message}`);
    },
  });

  const deletePenalty = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/penalties/${id}`, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/penalties"] });
      setDeleteConfirmId(null);
    },
  });

  const calculateOverstayDays = (originalDate: string, actualDate: string): number => {
    if (!originalDate || !actualDate) return 0;
    const [oDay, oMonth, oYear] = originalDate.split('/').map(Number);
    const [aDay, aMonth, aYear] = actualDate.split('/').map(Number);
    const original = new Date(oYear, oMonth - 1, oDay);
    const actual = new Date(aYear, aMonth - 1, aDay);
    const diffTime = actual.getTime() - original.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 0;
  };

  const handleSubmit = (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    
    console.log("Form submitted", { selectedEmployeeId, formData, penaltyType });
    
    if (!selectedEmployeeId || !formData.penaltyDate) {
      alert("Please select an employee and penalty date");
      return;
    }

    const [year, month, day] = formData.penaltyDate.split('-');
    const formattedPenaltyDate = `${day}/${month}/${year}`;

    if (penaltyType === "late_intimation") {
      createPenalty.mutate({
        employeeId: selectedEmployeeId,
        penaltyType: "late_intimation",
        penaltyDate: formattedPenaltyDate,
        penaltyDays: 3,
        notes: formData.notes || undefined,
      });
    } else {
      if (!formData.originalLeaveEndDate || !formData.actualReturnDate) {
        alert("Please enter both original leave end date and actual return date");
        return;
      }

      const [oYear, oMonth, oDay] = formData.originalLeaveEndDate.split('-');
      const formattedOriginal = `${oDay}/${oMonth}/${oYear}`;
      
      const [aYear, aMonth, aDay] = formData.actualReturnDate.split('-');
      const formattedActual = `${aDay}/${aMonth}/${aYear}`;

      const overstayDays = calculateOverstayDays(formattedOriginal, formattedActual);
      if (overstayDays <= 0) {
        alert("Actual return date must be after the original leave end date");
        return;
      }

      const penaltyDays = overstayDays * 1.5;

      createPenalty.mutate({
        employeeId: selectedEmployeeId,
        penaltyType: "overstay",
        penaltyDate: formattedPenaltyDate,
        originalLeaveEndDate: formattedOriginal,
        actualReturnDate: formattedActual,
        overstayDays: overstayDays,
        penaltyDays: penaltyDays,
        notes: formData.notes || undefined,
      });
    }
  };

  const getEmployeeName = (employeeId: string) => {
    const employee = employees.find(e => e.id === employeeId);
    return employee?.name || "Unknown";
  };

  if (penaltiesLoading || (isAdmin && employeesLoading)) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const lateIntimationPenalties = penalties.filter(p => p.penaltyType === 'late_intimation');
  const overstayPenalties = penalties.filter(p => p.penaltyType === 'overstay');

  const totalLateIntimationDays = lateIntimationPenalties.reduce((sum, p) => sum + p.penaltyDays, 0);
  const totalOverstayDays = overstayPenalties.reduce((sum, p) => sum + p.penaltyDays, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <AlertTriangle className="h-8 w-8 text-orange-500" />
        <h1 className="text-2xl font-bold text-gray-900">Penalties</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg shadow border-l-4 border-red-500">
          <div className="text-sm text-gray-500">Late Intimation Penalties</div>
          <div className="text-2xl font-bold text-red-600">{lateIntimationPenalties.length}</div>
          <div className="text-sm text-gray-500">{totalLateIntimationDays} penalty days</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border-l-4 border-orange-500">
          <div className="text-sm text-gray-500">Overstay Penalties</div>
          <div className="text-2xl font-bold text-orange-600">{overstayPenalties.length}</div>
          <div className="text-sm text-gray-500">{totalOverstayDays.toFixed(1)} penalty days</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border-l-4 border-purple-500">
          <div className="text-sm text-gray-500">Total Penalty Days</div>
          <div className="text-2xl font-bold text-purple-600">{(totalLateIntimationDays + totalOverstayDays).toFixed(1)}</div>
        </div>
      </div>

      {isAdmin && (
        <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Record Penalty</h2>
        
        <div className="flex gap-4 mb-4">
          <button
            type="button"
            onClick={() => setPenaltyType("late_intimation")}
            className={`px-4 py-2 rounded-md font-medium transition-colors ${
              penaltyType === "late_intimation"
                ? "bg-red-600 text-white"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
            }`}
          >
            Late Intimation (3 days)
          </button>
          <button
            type="button"
            onClick={() => setPenaltyType("overstay")}
            className={`px-4 py-2 rounded-md font-medium transition-colors ${
              penaltyType === "overstay"
                ? "bg-orange-600 text-white"
                : "bg-gray-200 text-gray-700 hover:bg-gray-300"
            }`}
          >
            Overstay (1.5x days)
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              >
                <option value="">Select employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>{emp.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Penalty Date</label>
              <input
                type="date"
                value={formData.penaltyDate}
                onChange={(e) => setFormData({ ...formData, penaltyDate: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          {penaltyType === "overstay" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Original Leave End Date</label>
                <input
                  type="date"
                  value={formData.originalLeaveEndDate}
                  onChange={(e) => setFormData({ ...formData, originalLeaveEndDate: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Actual Return Date</label>
                <input
                  type="date"
                  value={formData.actualReturnDate}
                  onChange={(e) => setFormData({ ...formData, actualReturnDate: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              rows={2}
              placeholder="Additional details about the penalty..."
            />
          </div>

          <div className="bg-gray-50 p-3 rounded-md">
            {penaltyType === "late_intimation" ? (
              <p className="text-sm text-gray-600">
                <strong>Late Intimation Penalty:</strong> Staff must inform about boarding a train or flight at least 1 day in advance of their due date. 
                Failure to do so results in a penalty of <span className="font-bold text-red-600">3 days salary</span>.
              </p>
            ) : (
              <p className="text-sm text-gray-600">
                <strong>Overstay Penalty:</strong> If staff overstays beyond their originally granted leave, the extra days will be counted as 
                <span className="font-bold text-orange-600"> 1.5 times</span> the number of days overstayed.
                {formData.originalLeaveEndDate && formData.actualReturnDate && (() => {
                  const [oYear, oMonth, oDay] = formData.originalLeaveEndDate.split('-');
                  const [aYear, aMonth, aDay] = formData.actualReturnDate.split('-');
                  const days = calculateOverstayDays(`${oDay}/${oMonth}/${oYear}`, `${aDay}/${aMonth}/${aYear}`);
                  if (days > 0) {
                    return (
                      <span className="block mt-2 font-medium">
                        Overstay: {days} days = <span className="text-orange-600">{(days * 1.5).toFixed(1)} penalty days</span>
                      </span>
                    );
                  }
                  return null;
                })()}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={createPenalty.isPending}
            className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
          >
            {createPenalty.isPending ? "Recording..." : "Record Penalty"}
          </button>
        </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h2 className="text-lg font-semibold text-gray-900">Penalty History</h2>
        </div>
        
        {penalties.length === 0 ? (
          <div className="p-6 text-center text-gray-500">
            No penalties recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Employee</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Details</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Penalty Days</th>
                  {isAdmin && <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {penalties.map((penalty) => (
                  <tr key={penalty.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4 text-gray-400" />
                        {penalty.penaltyDate}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      {getEmployeeName(penalty.employeeId)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        penalty.penaltyType === 'late_intimation'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-orange-100 text-orange-700'
                      }`}>
                        {penalty.penaltyType === 'late_intimation' ? 'Late Intimation' : 'Overstay'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {penalty.penaltyType === 'overstay' && penalty.overstayDays ? (
                        <span>
                          {penalty.overstayDays} days overstayed
                          {penalty.originalLeaveEndDate && penalty.actualReturnDate && (
                            <span className="text-xs text-gray-400 ml-1">
                              ({penalty.originalLeaveEndDate} to {penalty.actualReturnDate})
                            </span>
                          )}
                        </span>
                      ) : (
                        <span>{penalty.notes || "No travel intimation"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                      {penalty.penaltyDays.toFixed(1)} days
                    </td>
                    {isAdmin && (
                    <td className="px-4 py-3 whitespace-nowrap">
                      {deleteConfirmId === penalty.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => deletePenalty.mutate(penalty.id)}
                            className="text-red-600 hover:text-red-800 text-xs font-medium"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setDeleteConfirmId(null)}
                            className="text-gray-500 hover:text-gray-700 text-xs"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setDeleteConfirmId(penalty.id)}
                          className="text-red-500 hover:text-red-700"
                          title="Delete penalty"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
