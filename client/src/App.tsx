import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Navigation from "@/components/Navigation";
import Dashboard from "@/pages/dashboard";
import EmployeePage from "@/pages/employee";
import EmployeeProfile from "@/pages/EmployeeProfile";
import AdminEmployeeList from "@/pages/AdminEmployeeList";
import AdminEmployeeDetail from "@/pages/AdminEmployeeDetail";
import AdminProfile from "@/pages/AdminProfile";
import AddEmployee from "@/pages/AddEmployee";
import EditEmployee from "@/pages/EditEmployee";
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
  const { isAuthenticated, isLoading, isAdmin, error } = useAuth();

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

  // If there's an authentication error, show landing page
  if (error && error.message?.includes('401')) {
    return <Landing />;
  }

  if (!isAuthenticated) {
    return <Landing />;
  }

  return (
    <div className="min-h-screen bg-background">
      <Navigation />
      <Switch>
        {isAdmin ? (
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
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
