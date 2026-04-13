import { Switch, Route, Link, useLocation, Redirect } from "wouter";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { useAuth } from "./hooks/useAuth";
import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { Employee, LeaveRequest, LeaveBalance } from "@shared/schema";
import { TenantProvider, useTenant } from "./contexts/TenantContext";
import { Toaster } from "./components/Toaster";

// Import pages
import Dashboard from "./pages/Dashboard";
import EmployeeList from "./pages/EmployeeList";
import EmployeeDetail from "./pages/EmployeeDetail";
import AddEmployee from "./pages/AddEmployee";
import EditEmployee from "./pages/EditEmployee";
import LeaveStatus from "./pages/LeaveStatus";
import UserManagement from "./pages/UserManagement";
import OrganizationManagement from "./pages/OrganizationManagement";
import Overtime from "./pages/Overtime";
import LoansAndAdvances from "./pages/LoansAndAdvances";
import LateAttendance from "./pages/LateAttendance";
import Penalties from "./pages/Penalties";
import DogWalking from "./pages/DogWalking";
import AuditLog from "./pages/AuditLog";
import Attendance from "./pages/Attendance";
import AttendanceHistory from "./pages/AttendanceHistory";
import Locations from "./pages/Locations";
import SalaryStructure from "./pages/SalaryStructure";

function Landing() {
  const { login } = useAuth();
  
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">Employee Manager</h1>
        <p className="text-xl text-gray-600 mb-8">Complete Employee Management System</p>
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

function AdminNavigation() {
  const { logout, user, isSuperAdmin } = useAuth();
  const { tenantPath, overtimeEnabled } = useTenant();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);
  
  return (
    <nav className="bg-white shadow-sm border-b relative" role="navigation" aria-label="Primary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4 lg:space-x-6 flex-1 min-w-0">
            <h1 className="text-lg lg:text-xl font-semibold text-gray-900 whitespace-nowrap flex-shrink-0">Employee Manager</h1>
            {/* Desktop Navigation */}
            <div className="hidden md:flex space-x-1 lg:space-x-2 flex-1 overflow-x-auto">
              <Link href={tenantPath("/")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-dashboard">
                Dashboard
              </Link>
              <Link href={tenantPath("/employees")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-employees">
                Employees
              </Link>
              <Link href={tenantPath("/leave-status")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-leave-status">
                Leave Records
              </Link>
              {overtimeEnabled && (
                <Link href={tenantPath("/overtime")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-overtime">
                  Overtime
                </Link>
              )}
              <Link href={tenantPath("/loans")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-loans">
                Loans
              </Link>
              <Link href={tenantPath("/salary-structure")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-salary-structure">
                Salary
              </Link>
              <Link href={tenantPath("/late-attendance")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-late-attendance">
                Late Attendance
              </Link>
              <Link href={tenantPath("/penalties")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-penalties">
                Penalties
              </Link>
              <Link href={tenantPath("/dog-walking")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-dog-walking">
                Dog Walking
              </Link>
              <Link href={tenantPath("/attendance")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-attendance">
                Attendance
              </Link>
              <Link href={tenantPath("/locations")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-locations">
                Locations
              </Link>
              {isSuperAdmin && (
                <Link href={tenantPath("/user-management")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-user-management">
                  Users
                </Link>
              )}
              {isSuperAdmin && (
                <Link href={tenantPath("/organization-management")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-organization-management">
                  Organizations
                </Link>
              )}
              <Link href={tenantPath("/audit-log")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-audit-log">
                Activity Log
              </Link>
            </div>
          </div>
          
          <div className="flex items-center flex-shrink-0">
            {/* Desktop Logout */}
            <button
              onClick={logout}
              className="hidden md:block text-gray-500 hover:text-gray-700 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap"
              data-testid="button-logout"
            >
              Logout
            </button>
            
            {/* Mobile Menu Button */}
            <button
              onClick={toggleMobileMenu}
              className="md:hidden relative z-20 p-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100 touch-manipulation smooth-button"
              aria-label="Open menu"
              aria-controls="mobile-menu"
              aria-expanded={isMobileMenuOpen}
              data-testid="mobile-menu-trigger"
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        
        {/* Mobile Navigation Panel */}
        <div 
          id="mobile-menu" 
          className={`md:hidden absolute top-full left-0 right-0 bg-white border-t shadow-lg z-10 mobile-smooth ${isMobileMenuOpen ? 'block' : 'hidden'}`}
          role="menu"
        >
          <div className="px-4 py-2 space-y-1">
            <Link 
              href={tenantPath("/")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-dashboard"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Dashboard
            </Link>
            <Link 
              href={tenantPath("/employees")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-employees"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Employees
            </Link>
            <Link 
              href={tenantPath("/leave-status")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-leave-status"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Leave Records
            </Link>
            {overtimeEnabled && (
              <Link 
                href={tenantPath("/overtime")} 
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
                data-testid="mobile-nav-overtime"
                onClick={closeMobileMenu}
                role="menuitem"
              >
                Overtime
              </Link>
            )}
            <Link 
              href={tenantPath("/loans")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-loans"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Loans & Advances
            </Link>
            <Link 
              href={tenantPath("/salary-structure")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-salary-structure"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Salary Structure
            </Link>
            <Link 
              href={tenantPath("/late-attendance")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-late-attendance"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Late Attendance
            </Link>
            <Link 
              href={tenantPath("/penalties")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-penalties"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Penalties
            </Link>
            <Link 
              href={tenantPath("/dog-walking")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-dog-walking"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Dog Walking
            </Link>
            <Link 
              href={tenantPath("/attendance")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-attendance"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Attendance
            </Link>
            <Link 
              href={tenantPath("/locations")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-locations"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Locations
            </Link>
            {isSuperAdmin && (
              <Link 
                href={tenantPath("/user-management")} 
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
                data-testid="mobile-nav-user-management"
                onClick={closeMobileMenu}
                role="menuitem"
              >
                User Management
              </Link>
            )}
            {isSuperAdmin && (
              <Link 
                href={tenantPath("/organization-management")} 
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
                data-testid="mobile-nav-organization-management"
                onClick={closeMobileMenu}
                role="menuitem"
              >
                Organizations
              </Link>
            )}
            <Link 
              href={tenantPath("/audit-log")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-audit-log"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Activity Log
            </Link>
            <div className="border-t pt-2">
              <button
                onClick={() => {
                  logout();
                  closeMobileMenu();
                }}
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors min-h-[44px] flex items-center"
                data-testid="mobile-button-logout"
                role="menuitem"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

function EmployeeNavigation() {
  const { logout, user } = useAuth();
  const { tenantPath, overtimeEnabled } = useTenant();
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const toggleMobileMenu = () => setIsMobileMenuOpen(!isMobileMenuOpen);
  const closeMobileMenu = () => setIsMobileMenuOpen(false);
  
  return (
    <nav className="bg-white shadow-sm border-b relative" role="navigation" aria-label="Primary">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4 lg:space-x-6 flex-1 min-w-0">
            <h1 className="text-lg lg:text-xl font-semibold text-gray-900 whitespace-nowrap flex-shrink-0">Employee Manager</h1>
            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center space-x-2 lg:space-x-4">
              <Link
                href={tenantPath("/")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  !location.includes('/loans') && !location.includes('/late') && !location.includes('/dog')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Dashboard
              </Link>
              <Link
                href={tenantPath("/loans")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/loans')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Loans
              </Link>
              <Link
                href={tenantPath("/late-attendance")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/late-attendance')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Late
              </Link>
              <Link
                href={tenantPath("/penalties")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/penalties')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Penalties
              </Link>
              <Link
                href={tenantPath("/dog-walking")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/dog-walking')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Dog Walking
              </Link>
              <Link
                href={tenantPath("/attendance")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/attendance') && !location.includes('/late-attendance')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Attendance
              </Link>
              <Link
                href={tenantPath("/salary-structure")}
                className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                  location.includes('/salary-structure')
                    ? 'text-indigo-600 bg-indigo-50'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                Salary
              </Link>
              {overtimeEnabled && (
                <Link
                  href={tenantPath("/overtime")}
                  className={`px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                    location.includes('/overtime')
                      ? 'text-indigo-600 bg-indigo-50'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                  }`}
                >
                  Overtime
                </Link>
              )}
            </div>
          </div>
          
          <div className="flex items-center flex-shrink-0">
            {/* Desktop Logout */}
            <button
              onClick={logout}
              className="hidden md:block text-gray-500 hover:text-gray-700 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap"
              data-testid="button-logout"
            >
              Logout
            </button>
            
            {/* Mobile Menu Button */}
            <button
              onClick={toggleMobileMenu}
              className="md:hidden relative z-20 p-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-md text-gray-600 hover:text-gray-900 hover:bg-gray-100 touch-manipulation"
              aria-label="Open menu"
              aria-expanded={isMobileMenuOpen}
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
        
        {/* Mobile Navigation Panel */}
        <div 
          className={`md:hidden absolute top-full left-0 right-0 bg-white border-t shadow-lg z-10 ${isMobileMenuOpen ? 'block' : 'hidden'}`}
          role="menu"
        >
          <div className="px-4 py-2 space-y-1">
            <Link 
              href={tenantPath("/")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              My Dashboard
            </Link>
            <Link 
              href={tenantPath("/loans")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Loans & Advances
            </Link>
            <Link 
              href={tenantPath("/late-attendance")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Late Attendance
            </Link>
            <Link 
              href={tenantPath("/penalties")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Penalties
            </Link>
            <Link 
              href={tenantPath("/dog-walking")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Dog Walking
            </Link>
            <Link 
              href={tenantPath("/attendance")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Attendance
            </Link>
            <Link 
              href={tenantPath("/salary-structure")} 
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Salary Structure
            </Link>
            {overtimeEnabled && (
              <Link 
                href={tenantPath("/overtime")} 
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
                onClick={closeMobileMenu}
                role="menuitem"
              >
                Overtime
              </Link>
            )}
            <div className="border-t pt-2">
              <button
                onClick={() => {
                  logout();
                  closeMobileMenu();
                }}
                className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors min-h-[44px] flex items-center"
                role="menuitem"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}

function AdminApp() {
  return (
    <div className="min-h-screen bg-gray-50">
      <AdminNavigation />
      <main className="max-w-6xl mx-auto py-6 sm:px-6 lg:px-8">
        <Switch>
          <Route path="/t/:slug/" component={Dashboard} />
          <Route path="/t/:slug/employees" component={EmployeeList} />
          <Route path="/t/:slug/employees/new" component={AddEmployee} />
          <Route path="/t/:slug/employees/:id/edit" component={EditEmployee} />
          <Route path="/t/:slug/employees/:id" component={EmployeeDetail} />
          <Route path="/t/:slug/leave-status" component={LeaveStatus} />
          <Route path="/t/:slug/overtime" component={Overtime} />
          <Route path="/t/:slug/loans" component={LoansAndAdvances} />
          <Route path="/t/:slug/late-attendance" component={LateAttendance} />
          <Route path="/t/:slug/penalties" component={Penalties} />
          <Route path="/t/:slug/dog-walking" component={DogWalking} />
          <Route path="/t/:slug/attendance" component={Attendance} />
          <Route path="/t/:slug/attendance/history" component={AttendanceHistory} />
          <Route path="/t/:slug/locations" component={Locations} />
          <Route path="/t/:slug/user-management" component={UserManagement} />
          <Route path="/t/:slug/audit-log" component={AuditLog} />
          <Route path="/t/:slug/organization-management" component={OrganizationManagement} />
          <Route path="/t/:slug/salary-structure" component={SalaryStructure} />
        </Switch>
      </main>
    </div>
  );
}

function EmployeeApp() {
  return (
    <div className="min-h-screen bg-gray-50">
      <EmployeeNavigation />
      <main className="max-w-6xl mx-auto py-6 sm:px-6 lg:px-8">
        <Switch>
          <Route path="/t/:slug/" component={EmployeeDashboard} />
          <Route path="/t/:slug/loans" component={LoansAndAdvances} />
          <Route path="/t/:slug/late-attendance" component={LateAttendance} />
          <Route path="/t/:slug/penalties" component={Penalties} />
          <Route path="/t/:slug/dog-walking" component={DogWalking} />
          <Route path="/t/:slug/attendance" component={Attendance} />
          <Route path="/t/:slug/attendance/history" component={AttendanceHistory} />
          <Route path="/t/:slug/salary-structure" component={SalaryStructure} />
          <Route path="/t/:slug/overtime" component={Overtime} />
          <Route>
            <EmployeeDashboard />
          </Route>
        </Switch>
      </main>
    </div>
  );
}

function DogwalkerNavigation() {
  const { logout, user } = useAuth();
  const { tenantPath } = useTenant();
  
  return (
    <nav className="bg-white shadow-sm border-b" role="navigation" aria-label="Primary">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center space-x-4">
            <h1 className="text-lg lg:text-xl font-semibold text-gray-900">Employee Manager</h1>
            <Link
              href={tenantPath("/dog-walking")}
              className="px-3 py-2 rounded-md text-sm font-medium text-indigo-600 bg-indigo-50"
            >
              Dog Walking
            </Link>
          </div>
          <div className="flex items-center space-x-4">
            {user && (
              <span className="text-sm text-gray-600 hidden sm:block">
                {user.name}
              </span>
            )}
            <button
              onClick={logout}
              className="text-gray-600 hover:text-gray-900 text-sm font-medium"
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

function DogwalkerApp() {
  const { tenantPath } = useTenant();
  
  return (
    <div className="min-h-screen bg-gray-50">
      <DogwalkerNavigation />
      <main className="max-w-6xl mx-auto py-6 sm:px-6 lg:px-8">
        <Switch>
          <Route path="/t/:slug/dog-walking" component={DogWalking} />
          <Route path="/t/:slug/">
            <Redirect to={tenantPath("/dog-walking")} />
          </Route>
          <Route>
            <Redirect to={tenantPath("/dog-walking")} />
          </Route>
        </Switch>
      </main>
    </div>
  );
}

function EmployeeDashboard() {
  const { user } = useAuth();
  
  // Fetch current user's employee profile using self-scoped endpoint
  const { data: employee, isLoading } = useQuery<Employee | null>({
    queryKey: ["/api/me/employee"],
    enabled: !!user?.email
  });
  
  // Show loading state
  if (isLoading) {
    return <div className="text-center py-8">Loading your profile...</div>;
  }

  // If no employee record found, show the setup message
  if (!employee) {
    return (
      <div className="space-y-6">
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">My Profile</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700">Name</label>
              <p className="mt-1 text-sm text-gray-900" data-testid="text-employee-name">{user?.name}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <p className="mt-1 text-sm text-gray-900" data-testid="text-employee-email">{user?.email}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Role</label>
              <p className="mt-1 text-sm text-gray-900" data-testid="text-employee-role">Employee</p>
            </div>
          </div>
        </div>
        
        <div className="bg-white shadow rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">My Leave Summary</h3>
          <div className="text-center py-8 text-gray-500">
            <p>Leave tracking features will be available once your employee profile is set up by an administrator.</p>
          </div>
        </div>
      </div>
    );
  }

  // If employee record found, show the actual employee data
  return <EmployeeLeaveView employee={employee} />;
}

function EmployeeLeaveView({ employee }: { employee: Employee }) {
  const { data: leaveBalance, isLoading: balanceLoading } = useQuery<LeaveBalance>({
    queryKey: [`/api/employees/${employee.id}/leave-balance`],
  });
  
  const { data: leaveRequests, isLoading: leavesLoading } = useQuery<LeaveRequest[]>({
    queryKey: [`/api/employees/${employee.id}/leave-requests`],
  });

  if (balanceLoading || leavesLoading) {
    return <div className="text-center py-8">Loading your leave data...</div>;
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(amount);
  };

  const formatDate = (dateStr: string) => {
    const [day, month, year] = dateStr.split(/[-\/]/);
    return `${day}-${month.padStart(2, '0')}-${year}`;
  };

  return (
    <div className="space-y-6">
      {/* Employee Profile */}
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-4">My Profile</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700">Name</label>
            <p className="mt-1 text-sm text-gray-900" data-testid="text-employee-name">{employee.name}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Email</label>
            <p className="mt-1 text-sm text-gray-900" data-testid="text-employee-email">{employee.email}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Monthly Salary</label>
            <p className="mt-1 text-sm text-gray-900">{formatCurrency(employee.grossMonthlySalary)}</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Join Date</label>
            <p className="mt-1 text-sm text-gray-900">{formatDate(employee.joinDate)}</p>
          </div>
        </div>
      </div>

      {/* Leave Balance */}
      {leaveBalance && (
        <div className="bg-white shadow rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">My Leave Balance</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="text-center p-4 bg-blue-50 rounded-lg">
              <div className="text-2xl font-bold text-blue-600">{leaveBalance.allowableLeave}</div>
              <div className="text-sm text-blue-600">Allowable Days</div>
            </div>
            <div className="text-center p-4 bg-yellow-50 rounded-lg">
              <div className="text-2xl font-bold text-yellow-600">{leaveBalance.usedLeave}</div>
              <div className="text-sm text-yellow-600">Used Days</div>
            </div>
            <div className={`text-center p-4 rounded-lg ${leaveBalance.remainingLeave > 0 ? 'bg-green-50' : 'bg-red-50'}`}>
              <div className={`text-2xl font-bold ${leaveBalance.remainingLeave > 0 ? 'text-green-600' : 'text-red-600'}`}>
                {leaveBalance.remainingLeave}
              </div>
              <div className={`text-sm ${leaveBalance.remainingLeave > 0 ? 'text-green-600' : 'text-red-600'}`}>
                Remaining Days
              </div>
            </div>
          </div>
          
          {leaveBalance.excessLeave > 0 && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <h4 className="font-medium text-red-800 mb-2">Excess Leave Deduction</h4>
              <div className="text-sm text-red-700">
                <p>Excess Days: <strong>{leaveBalance.excessLeave}</strong></p>
                <p>Daily Rate: <strong>{formatCurrency(leaveBalance.dailySalary)}</strong></p>
                <p>Total Deduction: <strong>{formatCurrency(leaveBalance.deductionAmount)}</strong></p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Leave Records */}
      {leaveRequests && leaveRequests.length > 0 && (
        <div className="bg-white shadow rounded-lg p-6">
          <h3 className="text-lg font-medium text-gray-900 mb-4">My Leave Records</h3>
          <div className="space-y-4">
            {leaveRequests.map((leave: LeaveRequest) => (
              <div key={leave.id} className="border border-gray-200 rounded-lg p-4">
                <div className="flex justify-between items-start">
                  <div>
                    <p className="font-medium text-gray-900">
                      {formatDate(leave.startDate)} to {formatDate(leave.endDate)}
                    </p>
                    <p className="text-sm text-gray-600 mt-1">{leave.reason}</p>
                    <div className="flex items-center gap-4 mt-2">
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                        {leave.leaveType}
                      </span>
                      <span className="text-xs text-gray-500">
                        {leave.daysCount} days • Year: {leave.year}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AuthenticatedApp() {
  const { isAdmin, isEmployee, isDogwalker } = useAuth();
  
  // Dogwalkers get their own restricted app (only dog walking page)
  if (isDogwalker && !isAdmin) {
    return <DogwalkerApp />;
  }
  
  if (isAdmin) {
    return <AdminApp />;
  } else if (isEmployee) {
    return <EmployeeApp />;
  } else {
    // Fallback for users without a clear role
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Account Setup Required</h2>
          <p className="text-gray-600">Please contact your administrator to set up your account.</p>
        </div>
      </div>
    );
  }
}

function SessionExpiredScreen() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/80 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 text-center">
        <div className="text-5xl mb-4">🔒</div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Session Expired</h2>
        <p className="text-gray-600 mb-2">
          Your login session has timed out. Please tap the button below to log in again.
        </p>
        <p className="text-sm text-gray-400 mb-6">
          You may be asked to verify with Google. Complete that step and you will be brought straight back.
        </p>
        <a
          href="/api/auth/login"
          className="block w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition-colors"
        >
          Log in again
        </a>
      </div>
    </div>
  );
}

function Router() {
  const { isAuthenticated, isLoading, needsAuth, user } = useAuth();
  const [location] = useLocation();
  const [sessionExpired, setSessionExpired] = useState(false);

  const { data: tenantConfig } = useQuery<{ organizationSlug: string }>({
    queryKey: ['/api/tenant/config'],
    enabled: isAuthenticated,
  });

  // Listen for session-expired events fired by the query client
  useEffect(() => {
    const handler = () => setSessionExpired(true);
    window.addEventListener('session-expired', handler);
    return () => window.removeEventListener('session-expired', handler);
  }, []);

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

  // Redirect root path to user's organization tenant when authenticated
  if (location === '/') {
    if (isAuthenticated && tenantConfig?.organizationSlug) {
      return <Redirect to={`/t/${tenantConfig.organizationSlug}/dashboard`} />;
    }
    return <Redirect to="/t/default/" />;
  }

  return (
    <>
      {sessionExpired && <SessionExpiredScreen />}
      {isAuthenticated ? <AuthenticatedApp /> : <Landing />}
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TenantProvider>
        <Router />
        <Toaster />
      </TenantProvider>
    </QueryClientProvider>
  );
}