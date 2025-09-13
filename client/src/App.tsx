import { Switch, Route } from "wouter";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { useAuth } from "./hooks/useAuth";

// Import pages
import Dashboard from "./pages/Dashboard";
import EmployeeList from "./pages/EmployeeList";
import EmployeeDetail from "./pages/EmployeeDetail";
import AddEmployee from "./pages/AddEmployee";
import LeaveRequests from "./pages/LeaveRequests";
import AddLeaveRequest from "./pages/AddLeaveRequest";

function Landing() {
  const { login } = useAuth();
  
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Leave Tracker</h1>
        <p className="text-xl text-gray-600 mb-8">Simple Employee Leave Management</p>
        <button
          onClick={login}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg transition-colors"
          data-testid="button-login"
        >
          Get Started
        </button>
      </div>
    </div>
  );
}

function Navigation() {
  const { logout } = useAuth();
  
  return (
    <nav className="bg-white shadow-sm border-b">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center space-x-8">
            <h1 className="text-xl font-semibold text-gray-900">Leave Tracker</h1>
            <div className="hidden md:flex space-x-4">
              <a href="/" className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium" data-testid="nav-dashboard">
                Dashboard
              </a>
              <a href="/employees" className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium" data-testid="nav-employees">
                Employees
              </a>
              <a href="/leave-requests" className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium" data-testid="nav-leave-requests">
                Leave Requests
              </a>
            </div>
          </div>
          <div className="flex items-center">
            <button
              onClick={logout}
              className="text-gray-500 hover:text-gray-700 px-3 py-2 rounded-md text-sm font-medium"
              data-testid="button-logout"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

function AuthenticatedApp() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Navigation />
      <main className="max-w-6xl mx-auto py-6 sm:px-6 lg:px-8">
        <Switch>
          <Route path="/" component={Dashboard} />
          <Route path="/employees" component={EmployeeList} />
          <Route path="/employees/new" component={AddEmployee} />
          <Route path="/employees/:id" component={EmployeeDetail} />
          <Route path="/leave-requests" component={LeaveRequests} />
          <Route path="/leave-requests/new" component={AddLeaveRequest} />
        </Switch>
      </main>
    </div>
  );
}

function Router() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-center">
          <div className="h-8 bg-gray-200 rounded w-32 mx-auto mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-24 mx-auto"></div>
        </div>
      </div>
    );
  }

  return isAuthenticated ? <AuthenticatedApp /> : <Landing />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router />
    </QueryClientProvider>
  );
}