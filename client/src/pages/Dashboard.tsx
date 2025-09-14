import { useQuery } from "@tanstack/react-query";

interface DashboardStats {
  totalEmployees: number;
  onLeaveToday: number;
  pendingRequests: number;
  totalLeaveBalance: number;
}

export default function Dashboard() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"]
  });

  const { data: employees = [] } = useQuery({
    queryKey: ["/api/employees"]
  });

  const { data: leaveRequests = [] } = useQuery<any[]>({
    queryKey: ["/api/leave-requests", "pending"]
  });

  if (isLoading) {
    return (
      <div className="animate-pulse">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="bg-white p-6 rounded-lg shadow">
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
              <div className="h-8 bg-gray-200 rounded w-1/2"></div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900" data-testid="text-page-title">Dashboard</h1>
        <p className="mt-1 text-gray-600">Overview of your leave management system</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-employees">
          <div className="text-sm font-medium text-gray-500">Total Employees</div>
          <div className="text-2xl font-bold text-gray-900">{stats?.totalEmployees || 0}</div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-on-leave">
          <div className="text-sm font-medium text-gray-500">On Leave Today</div>
          <div className="text-2xl font-bold text-blue-600">{stats?.onLeaveToday || 0}</div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-pending">
          <div className="text-sm font-medium text-gray-500">Pending Requests</div>
          <div className="text-2xl font-bold text-orange-600">{stats?.pendingRequests || 0}</div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-balance">
          <div className="text-sm font-medium text-gray-500">Total Leave Balance</div>
          <div className="text-2xl font-bold text-green-600">{stats?.totalLeaveBalance || 0}</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <a
              href="/employees/new"
              className="block w-full text-left px-4 py-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              data-testid="button-add-employee"
            >
              <span className="font-medium text-blue-700">Add Employee</span>
              <p className="text-sm text-blue-600">Register a new employee in the system</p>
            </a>
            
            <a
              href="/leave-requests/new"
              className="block w-full text-left px-4 py-3 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
              data-testid="button-add-leave-request"
            >
              <span className="font-medium text-green-700">Submit Leave Request</span>
              <p className="text-sm text-green-600">Request time off for an employee</p>
            </a>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {leaveRequests.slice(0, 3).map((request: any) => (
              <div key={request.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium text-gray-900">{request.employeeId}</p>
                  <p className="text-sm text-gray-600">{request.leaveType} leave - {request.daysCount} days</p>
                </div>
                <span className="px-2 py-1 text-xs font-medium bg-orange-100 text-orange-700 rounded-full">
                  {request.status}
                </span>
              </div>
            )) || (
              <p className="text-gray-500 text-center py-4">No recent activity</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}