import { useState, FormEvent } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "../lib/queryClient";
import { useAuth } from "../hooks/useAuth";
import { Trash2, AlertTriangle } from "lucide-react";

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
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [penaltyDate, setPenaltyDate] = useState("");
  const [originalLeaveEndDate, setOriginalLeaveEndDate] = useState("");
  const [actualReturnDate, setActualReturnDate] = useState("");
  const [notes, setNotes] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
    enabled: isAdmin,
  });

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
      queryClient.invalidateQueries({ queryKey: ["/api/penalties/my"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setPenaltyDate("");
      setOriginalLeaveEndDate("");
      setActualReturnDate("");
      setNotes("");
      setSelectedEmployeeId("");
      alert("Penalty recorded successfully!");
    },
    onError: (error: Error) => {
      alert("Failed to record penalty: " + error.message);
    },
  });

  const deletePenalty = useMutation({
    mutationFn: (id: string) => apiRequest("/api/penalties/" + id, {
      method: "DELETE",
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/penalties"] });
      queryClient.invalidateQueries({ queryKey: ["/api/penalties/my"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setDeleteConfirmId(null);
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    
    if (!selectedEmployeeId) {
      alert("Please select an employee");
      return;
    }
    if (!penaltyDate) {
      alert("Please select a penalty date");
      return;
    }

    const parts = penaltyDate.split('-');
    const formattedPenaltyDate = parts[2] + "/" + parts[1] + "/" + parts[0];

    if (penaltyType === "late_intimation") {
      createPenalty.mutate({
        employeeId: selectedEmployeeId,
        penaltyType: "late_intimation",
        penaltyDate: formattedPenaltyDate,
        penaltyDays: 3,
        notes: notes || undefined,
      });
    } else {
      if (!originalLeaveEndDate || !actualReturnDate) {
        alert("Please enter both original leave end date and actual return date");
        return;
      }

      const oParts = originalLeaveEndDate.split('-');
      const aParts = actualReturnDate.split('-');
      const formattedOriginal = oParts[2] + "/" + oParts[1] + "/" + oParts[0];
      const formattedActual = aParts[2] + "/" + aParts[1] + "/" + aParts[0];

      const origDate = new Date(originalLeaveEndDate);
      const actDate = new Date(actualReturnDate);
      const diffTime = actDate.getTime() - origDate.getTime();
      const overstayDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (overstayDays <= 0) {
        alert("Actual return date must be after the original leave end date");
        return;
      }

      createPenalty.mutate({
        employeeId: selectedEmployeeId,
        penaltyType: "overstay",
        penaltyDate: formattedPenaltyDate,
        originalLeaveEndDate: formattedOriginal,
        actualReturnDate: formattedActual,
        overstayDays: overstayDays,
        penaltyDays: (overstayDays * 1.5) + 3,
        notes: notes || undefined,
      });
    }
  };

  const getEmployeeName = (employeeId: string) => {
    const emp = employees.find(e => e.id === employeeId);
    return emp ? emp.name : "Unknown";
  };

  const lateIntimationOnlyPenalties = penalties.filter(p => p.penaltyType === 'late_intimation');
  const overstayPenalties = penalties.filter(p => p.penaltyType === 'overstay');
  const totalLateIntimationCount = lateIntimationOnlyPenalties.length + overstayPenalties.length;
  const totalLateIntimationDays = lateIntimationOnlyPenalties.reduce((sum, p) => sum + p.penaltyDays, 0) + (overstayPenalties.length * 3);
  const totalOverstayDays = overstayPenalties.reduce((sum, p) => sum + ((p.overstayDays || 0) * 1.5), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <AlertTriangle className="h-8 w-8 text-orange-500" />
        <h1 className="text-2xl font-bold text-gray-900">Penalties</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-lg shadow border-l-4 border-red-500">
          <div className="text-sm text-gray-500">Late Intimation</div>
          <div className="text-2xl font-bold text-red-600">{totalLateIntimationCount}</div>
          <div className="text-sm text-gray-500">{totalLateIntimationDays} penalty days</div>
        </div>
        <div className="bg-white p-4 rounded-lg shadow border-l-4 border-orange-500">
          <div className="text-sm text-gray-500">Late Arrival (Overstay)</div>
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
              className={penaltyType === "late_intimation" ? "px-4 py-2 rounded-md font-medium bg-red-600 text-white" : "px-4 py-2 rounded-md font-medium bg-gray-200 text-gray-700 hover:bg-gray-300"}
            >
              Late Intimation (3 days)
            </button>
            <button
              type="button"
              onClick={() => setPenaltyType("overstay")}
              className={penaltyType === "overstay" ? "px-4 py-2 rounded-md font-medium bg-orange-600 text-white" : "px-4 py-2 rounded-md font-medium bg-gray-200 text-gray-700 hover:bg-gray-300"}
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
                  value={penaltyDate}
                  onChange={(e) => setPenaltyDate(e.target.value)}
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
                    value={originalLeaveEndDate}
                    onChange={(e) => setOriginalLeaveEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Actual Return Date</label>
                  <input
                    type="date"
                    value={actualReturnDate}
                    onChange={(e) => setActualReturnDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
              </div>
            )}

            {penaltyType === "overstay" && originalLeaveEndDate && actualReturnDate && (
              <div className="bg-orange-50 p-4 rounded-md">
                <p className="text-sm text-orange-800">
                  <strong>Calculation Preview:</strong><br />
                  {(() => {
                    const origDate = new Date(originalLeaveEndDate);
                    const actDate = new Date(actualReturnDate);
                    const diffTime = actDate.getTime() - origDate.getTime();
                    const days = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    if (days <= 0) return "Invalid dates - actual return must be after original end date";
                    const overstayPenalty = days * 1.5;
                    const total = overstayPenalty + 3;
                    return days + " days overstay x 1.5 = " + overstayPenalty.toFixed(1) + " + 3 (non-intimation) = " + total.toFixed(1) + " penalty days";
                  })()}
                </p>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Additional notes about this penalty..."
              />
            </div>

            <button
              type="submit"
              disabled={createPenalty.isPending}
              className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              {createPenalty.isPending ? "Recording..." : "Record Penalty"}
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Penalty History</h2>
        </div>
        
        {penaltiesLoading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto"></div>
          </div>
        ) : penalties.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            No penalties recorded yet
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date Due</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Revised Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Days Overstay</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Breakdown</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Notes</th>
                  {isAdmin && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {penalties.map((penalty) => (
                  <tr key={penalty.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {getEmployeeName(penalty.employeeId)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={penalty.penaltyType === 'late_intimation' ? 'px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-800' : 'px-2 py-1 text-xs font-medium rounded-full bg-orange-100 text-orange-800'}>
                        {penalty.penaltyType === 'late_intimation' ? 'Late Intimation' : 'Non-intimation & Overstay'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {penalty.originalLeaveEndDate || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {penalty.actualReturnDate || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {penalty.overstayDays || '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {penalty.penaltyType === 'late_intimation' ? (
                        <span>3 days (late intimation)</span>
                      ) : (
                        <span>
                          {penalty.overstayDays} × 1.5 = {(penalty.overstayDays || 0) * 1.5} + 3
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {penalty.penaltyDays.toFixed(1)} days
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate">
                      {penalty.notes || '-'}
                    </td>
                    {isAdmin && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {deleteConfirmId === penalty.id ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() => deletePenalty.mutate(penalty.id)}
                              className="text-red-600 hover:text-red-800 font-medium"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setDeleteConfirmId(null)}
                              className="text-gray-600 hover:text-gray-800"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setDeleteConfirmId(penalty.id)}
                            className="text-red-600 hover:text-red-800"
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
