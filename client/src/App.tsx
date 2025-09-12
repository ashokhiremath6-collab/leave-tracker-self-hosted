import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { OrganizationProvider } from "./contexts/OrganizationContext";
import Navigation from "@/components/Navigation";
import { DebugBanner } from "@/components/DebugBanner";
import Dashboard from "@/pages/dashboard";
import EmployeePage from "@/pages/employee";
import EmployeeProfile from "@/pages/EmployeeProfile";
import AdminEmployeeList from "@/pages/AdminEmployeeList";
import AdminEmployeeDetail from "@/pages/AdminEmployeeDetail";
import AdminProfile from "@/pages/AdminProfile";
import AddEmployee from "@/pages/AddEmployee";
import EditEmployee from "@/pages/EditEmployee";
import SuperAdminDashboard from "@/pages/SuperAdminDashboard";
import Setup from "@/pages/setup";
import Invite from "@/pages/Invite";
import NotFound from "@/pages/not-found";

function Landing() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Leave Tracker</h1>
        <p className="text-xl text-gray-600 mb-8">Employee Leave Management System</p>
        <button
          onClick={() => (window.location.href = "/api/login")}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-6 rounded-lg transition-colors"
        >
          Login with Replit
        </button>
      </div>
    </div>
  );
}

function Router() {
  const { isAuthenticated, isLoading, isAdmin, isSuperAdmin } = useAuth();
  
  // Check if system needs initialization
  const { data: initStatus, isLoading: initLoading } = useQuery({
    queryKey: ["/api/init/status"],
    retry: false,
  });

  if (isLoading || initLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-center">
          <div className="h-8 bg-gray-200 rounded w-32 mx-auto mb-4"></div>
          <div className="h-4 bg-gray-200 rounded w-24 mx-auto"></div>
        </div>
      </div>
    );
  }

  // Handle invite route before authentication checks (available to all users)
  return (
    <Switch>
      <Route path="/invite/:token" component={Invite} />
      {(() => {
        // If system needs initialization, show setup page
        if ((initStatus as any)?.needsInitialization) {
          return <Setup />;
        }

        if (!isAuthenticated) {
          return <Landing />;
        }

        // Authenticated user routes with navigation
        return (
          <div className="min-h-screen bg-background">
            <DebugBanner />
            <Navigation />
            <Switch>
              {isSuperAdmin ? (
                <>
                  <Route path="/" component={SuperAdminDashboard} />
                  <Route path="/super-admin" component={SuperAdminDashboard} />
                  <Route path="/admin/employees" component={AdminEmployeeList} />
                  <Route path="/admin/employees/new" component={AddEmployee} />
                  <Route path="/admin/employees/:id/edit" component={EditEmployee} />
                  <Route path="/admin/employees/:id" component={AdminEmployeeDetail} />
                  <Route path="/admin/profile" component={AdminProfile} />
                  <Route path="/employee/:id" component={EmployeePage} />
                </>
              ) : isAdmin ? (
                <>
                  <Route path="/" component={Dashboard} />
                  <Route path="/admin/employees" component={AdminEmployeeList} />
                  <Route path="/admin/employees/new" component={AddEmployee} />
                  <Route path="/admin/employees/:id/edit" component={EditEmployee} />
                  <Route path="/admin/employees/:id" component={AdminEmployeeDetail} />
                  <Route path="/admin/profile" component={AdminProfile} />
                  <Route path="/employee/:id" component={EmployeePage} />
                </>
              ) : (
                <>
                  <Route path="/" component={EmployeeProfile} />
                </>
              )}
              <Route component={NotFound} />
            </Switch>
          </div>
        );
      })()}
    </Switch>
  );

}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <OrganizationProvider>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </OrganizationProvider>
    </QueryClientProvider>
  );
}

export default App;
