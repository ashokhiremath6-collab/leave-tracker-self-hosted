import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/queryClient";
import type { LeaveRequest, Employee } from "@shared/schema";

export default function LeaveRequests() {
  const { data: leaveRequests, isLoading } = useQuery<LeaveRequest[]>({
    queryKey: ["/api/leave-requests"]
  });

  const { data: employees } = useQuery<Employee[]>({
    queryKey: ["/api/employees"]
  });

  // Check current user auth status for debugging
  const { data: currentUser } = useQuery({
    queryKey: ["/api/auth/user"]
  });

  const queryClient = useQueryClient();

  const updateLeaveRequest = useMutation({
    mutationFn: ({ id, status }: { id: string, status: string }) => {
      console.log(`Attempting to update leave request ${id} to status: ${status}`);
      return apiRequest(`/api/leave-requests/${id}`, {
        method: "PUT",
        body: JSON.stringify({ status }),
      });
    },
    onSuccess: (data, variables) => {
      console.log(`Successfully updated leave request ${variables.id} to ${variables.status}`);
      queryClient.invalidateQueries({ queryKey: ["/api/leave-requests"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      alert(`Leave request ${variables.status} successfully!`);
    },
    onError: (error: any, variables) => {
      console.error("Failed to update leave request:", error);
      const errorMessage = error?.response?.data?.message || error?.message || "Failed to update leave request";
      console.error("Full error object:", error);
      alert(`Error: ${errorMessage}. Check console for details.`);
    },
  });

  const getEmployeeName = (employeeId: string) => {
    const employee = employees?.find((emp) => emp.id === employeeId);
    return employee?.name || "Unknown Employee";
  };

  const handleApprove = (id: string) => {
    updateLeaveRequest.mutate({ id, status: "approved" });
  };

  const handleReject = (id: string) => {
    updateLeaveRequest.mutate({ id, status: "rejected" });
  };

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <div className="space-y-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-white p-6 rounded-lg shadow">
              <div className="h-6 bg-gray-200 rounded w-1/3 mb-2"></div>
              <div className="h-4 bg-gray-200 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Leave Requests</h1>
          <p className="mt-1 text-gray-600">Manage employee leave requests</p>
          {/* Debug info for authentication */}
          {currentUser && (
            <div className="mt-2 text-xs text-gray-500 border border-gray-200 rounded p-2">
              Debug: User: {currentUser.email}, Role: {currentUser.role}
            </div>
          )}
        </div>
        <a
          href="/leave-requests/new"
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          data-testid="button-add-leave-request"
        >
          Submit Leave Request
        </a>
      </div>

      {leaveRequests && leaveRequests.length > 0 ? (
        <div className="space-y-4">
          {leaveRequests.map((request) => (
            <div key={request.id} className="bg-white p-6 rounded-lg shadow" data-testid={`card-leave-request-${request.id}`}>
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-4 mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {getEmployeeName(request.employeeId)}
                    </h3>
                    <span className={`px-3 py-1 text-sm font-medium rounded-full ${
                      request.status === "approved" ? "bg-green-100 text-green-800" :
                      request.status === "rejected" ? "bg-red-100 text-red-800" :
                      "bg-yellow-100 text-yellow-800"
                    }`}>
                      {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <span className="font-medium text-gray-500">Leave Type:</span>
                      <p className="text-gray-900 capitalize">{request.leaveType}</p>
                    </div>
                    <div>
                      <span className="font-medium text-gray-500">Duration:</span>
                      <p className="text-gray-900">{request.daysCount} days</p>
                    </div>
                    <div>
                      <span className="font-medium text-gray-500">Start Date:</span>
                      <p className="text-gray-900">{request.startDate}</p>
                    </div>
                    <div>
                      <span className="font-medium text-gray-500">End Date:</span>
                      <p className="text-gray-900">{request.endDate}</p>
                    </div>
                  </div>
                  
                  {request.reason && (
                    <div className="mt-4">
                      <span className="font-medium text-gray-500">Reason:</span>
                      <p className="text-gray-900 mt-1">{request.reason}</p>
                    </div>
                  )}
                </div>
                
                {request.status === "pending" && (
                  <div className="flex space-x-2 ml-4">
                    <button
                      onClick={() => handleApprove(request.id)}
                      disabled={updateLeaveRequest.isPending}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white text-sm rounded-lg transition-colors"
                      data-testid={`button-approve-${request.id}`}
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handleReject(request.id)}
                      disabled={updateLeaveRequest.isPending}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-400 text-white text-sm rounded-lg transition-colors"
                      data-testid={`button-reject-${request.id}`}
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <div className="text-gray-500 text-lg mb-4">No leave requests found</div>
          <p className="text-gray-400 mb-6">Leave requests will appear here once submitted</p>
          <a
            href="/leave-requests/new"
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors"
            data-testid="button-add-first-leave-request"
          >
            Submit First Request
          </a>
        </div>
      )}
    </div>
  );
}