import { useQuery } from "@tanstack/react-query";
import { Users, Calendar, AlertTriangle, IndianRupee } from "lucide-react";
import { Link, useLocation } from "wouter";
import { useContext, createContext } from "react";

// Tenant context helper
interface TenantContextType {
  tenantSlug: string;
  tenantPath: (path: string) => string;
}

const TenantContext = createContext<TenantContextType | null>(null);

function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
    // Fallback - extract tenant from current URL
    const [location] = useLocation();
    const tenantMatch = location.match(/^\/t\/([^\/]+)/);
    const tenantSlug = tenantMatch ? tenantMatch[1] : 'hiremath-organization';
    
    const tenantPath = (path: string) => {
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `/t/${tenantSlug}${cleanPath}`;
    };
    
    return { tenantSlug, tenantPath };
  }
  return context;
}

interface DashboardStats {
  totalEmployees: number;
  onLeaveToday: number;
  excessLeaveCount: number;
  totalDeductions: number;
}

export default function Dashboard() {
  const { tenantPath } = useTenant();

  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"]
  });

  const { data: employees = [] } = useQuery<any[]>({
    queryKey: ["/api/employees"]
  });

  const { data: leaveRequests = [] } = useQuery<any[]>({
    queryKey: ["/api/leave-requests"]
  });



  // Create employee lookup map for displaying names
  const employeeMap = (employees as any[]).reduce((acc: any, emp: any) => {
    acc[emp.id] = emp.name;
    return acc;
  }, {});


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
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Total Employees</div>
              <div className="text-3xl font-bold text-gray-900">{stats?.totalEmployees || 0}</div>
            </div>
            <div className="p-3 bg-blue-100 rounded-full">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-on-leave">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">On Leave Today</div>
              <div className="text-3xl font-bold text-blue-600">{stats?.onLeaveToday || 0}</div>
            </div>
            <div className="p-3 bg-yellow-100 rounded-full">
              <Calendar className="h-6 w-6 text-yellow-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-excess-leave">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Excess Leave Cases</div>
              <div className="text-3xl font-bold text-red-600">{stats?.excessLeaveCount || 0}</div>
            </div>
            <div className="p-3 bg-red-100 rounded-full">
              <AlertTriangle className="h-6 w-6 text-red-600" />
            </div>
          </div>
        </div>
        
        <div className="bg-white p-6 rounded-lg shadow" data-testid="card-stat-deductions">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-gray-500">Total Deductions</div>
              <div className="text-3xl font-bold text-gray-900 flex items-center">
                <IndianRupee className="h-6 w-6 mr-1" />{stats?.totalDeductions || 0}
              </div>
            </div>
            <div className="p-3 bg-gray-100 rounded-full">
              <IndianRupee className="h-6 w-6 text-gray-600" />
            </div>
          </div>
        </div>
      </div>


      {/* Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-3">
            <Link
              href={tenantPath("/employees/new")}
              className="block w-full text-left px-4 py-3 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
              data-testid="button-add-employee"
            >
              <span className="font-medium text-blue-700">Add Employee</span>
              <p className="text-sm text-blue-600">Register a new employee in the system</p>
            </Link>
            
            <Link
              href={tenantPath("/leave-status")}
              className="block w-full text-left px-4 py-3 bg-green-50 hover:bg-green-100 rounded-lg transition-colors"
              data-testid="button-add-leave-request"
            >
              <span className="font-medium text-green-700">Manage Leave Records</span>
              <p className="text-sm text-green-600">Add and manage employee leave records</p>
            </Link>
          </div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Activity</h2>
          <div className="space-y-3">
            {leaveRequests.slice(0, 3).map((request: any) => (
              <div key={request.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div>
                  <p className="font-medium text-gray-900">{employeeMap[request.employeeId] || 'Unknown Employee'}</p>
                  <p className="text-sm text-gray-600">{request.leaveType} leave - {request.daysCount} days</p>
                </div>
                <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">
                  active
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