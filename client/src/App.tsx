import { Switch, Route, Link, useLocation, Redirect } from "wouter";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { useAuth } from "./hooks/useAuth";
import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { Employee } from "@shared/schema";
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
import { EmployeeLeaveTab } from "./pages/LeaveStatus";
import HouseholdExpenses from "./pages/HouseholdExpenses";

function Landing() {
  const [orgName, setOrgName] = useState("");
  const [mode, setMode] = useState<"choose" | "create" | "login">("choose");

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orgName.trim();
    if (!trimmed) return;
    window.location.href = `/api/auth/signup?orgName=${encodeURIComponent(trimmed)}`;
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50 px-4">
      <div className="w-full max-w-md">
        {/* Logo / Title */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-600 rounded-2xl mb-4 shadow-lg">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Employee Manager</h1>
          <p className="text-gray-500 mt-2">Manage your team's leave, attendance, loans & more</p>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8">
          {mode === "choose" && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-gray-800 text-center mb-6">How would you like to get started?</h2>
              <button
                onClick={() => setMode("create")}
                className="w-full flex items-center px-5 py-4 rounded-xl border-2 border-blue-100 hover:border-blue-400 hover:bg-blue-50 transition-all group"
                data-testid="button-create-org"
              >
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors flex-shrink-0">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                </div>
                <div className="ml-4 text-left">
                  <p className="font-semibold text-gray-800">Create my organisation</p>
                  <p className="text-sm text-gray-500">Set up a new account for your company</p>
                </div>
              </button>

              <button
                onClick={() => setMode("login")}
                className="w-full flex items-center px-5 py-4 rounded-xl border-2 border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-all group"
                data-testid="button-existing-org"
              >
                <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center group-hover:bg-gray-200 transition-colors flex-shrink-0">
                  <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                  </svg>
                </div>
                <div className="ml-4 text-left">
                  <p className="font-semibold text-gray-800">I already have an account</p>
                  <p className="text-sm text-gray-500">Log in to your existing organisation</p>
                </div>
              </button>
            </div>
          )}

          {mode === "create" && (
            <div>
              <button onClick={() => setMode("choose")} className="flex items-center text-sm text-gray-500 hover:text-gray-700 mb-6">
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <h2 className="text-lg font-semibold text-gray-800 mb-1">Create your organisation</h2>
              <p className="text-sm text-gray-500 mb-6">Enter your company name to get started. You'll be asked to log in with Replit to complete the setup.</p>
              <form onSubmit={handleCreateSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Company / Organisation name</label>
                  <input
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="e.g. Acme Pvt Ltd"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    autoFocus
                    required
                    data-testid="input-org-name"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!orgName.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-semibold py-3 px-6 rounded-xl transition-colors"
                  data-testid="button-submit-create"
                >
                  Continue to login →
                </button>
              </form>
            </div>
          )}

          {mode === "login" && (
            <div>
              <button onClick={() => setMode("choose")} className="flex items-center text-sm text-gray-500 hover:text-gray-700 mb-6">
                <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <h2 className="text-lg font-semibold text-gray-800 mb-1">Log in to your organisation</h2>
              <p className="text-sm text-gray-500 mb-6">
                Log in with your Replit account. You'll be taken to your organisation's dashboard automatically.
              </p>
              <a
                href="/api/auth/login"
                className="block w-full text-center bg-gray-800 hover:bg-gray-900 text-white font-semibold py-3 px-6 rounded-xl transition-colors"
                data-testid="button-login"
              >
                Log in with Replit
              </a>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-gray-400 mt-6">
          Employee Manager — Secure, multi-tenant HR management
        </p>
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
            <div className="hidden md:flex space-x-1 lg:space-x-2 flex-1 overflow-x-auto nav-scroll">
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
              <Link href={tenantPath("/household-expenses")} className="text-gray-600 hover:text-gray-900 px-2 lg:px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap" data-testid="nav-household-expenses">
                Household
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
                Other Activity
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
              href={tenantPath("/household-expenses")}
              className="block w-full text-left px-3 py-3 rounded-md text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 transition-colors min-h-[44px] flex items-center"
              data-testid="mobile-nav-household-expenses"
              onClick={closeMobileMenu}
              role="menuitem"
            >
              Household Expenses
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
              Other Activity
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
                Other Activity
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
              Other Activity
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
          <Route path="/t/:slug/household-expenses/history" component={HouseholdExpenses} />
          <Route path="/t/:slug/household-expenses/categories" component={HouseholdExpenses} />
          <Route path="/t/:slug/household-expenses" component={HouseholdExpenses} />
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
          <Route path="/t/:slug/household-expenses/history" component={HouseholdExpenses} />
          <Route path="/t/:slug/household-expenses/categories" component={HouseholdExpenses} />
          <Route path="/t/:slug/household-expenses" component={HouseholdExpenses} />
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
              Other Activity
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

  // If employee record found, show the full leave view (same as admin sees, read-only)
  return <EmployeeLeaveTab employee={employee} readOnly={true} />;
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

const LAST_SLUG_KEY = 'em_last_org_slug';

function Router() {
  const { isAuthenticated, isLoading, needsAuth, user } = useAuth();
  const [location] = useLocation();
  const [sessionExpired, setSessionExpired] = useState(false);

  const { data: tenantConfig, isLoading: tenantConfigLoading } = useQuery<{ organizationSlug: string }>({
    queryKey: ['/api/tenant/config'],
    enabled: isAuthenticated,
    staleTime: 0,
  });

  // Persist the real slug in localStorage so next open can redirect instantly
  useEffect(() => {
    if (tenantConfig?.organizationSlug) {
      localStorage.setItem(LAST_SLUG_KEY, tenantConfig.organizationSlug);
    }
  }, [tenantConfig?.organizationSlug]);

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

  // Redirect authenticated users at root to their organisation dashboard
  if (location === '/') {
    if (!isAuthenticated) {
      return <Landing />;
    }
    // Use known slug immediately (from cache or localStorage) to avoid a flash of Landing
    const slug = tenantConfig?.organizationSlug || localStorage.getItem(LAST_SLUG_KEY);
    if (slug) {
      return <Redirect to={`/t/${slug}/dashboard`} />;
    }
    // Tenant config still loading — show spinner so we never flash Landing or redirect to a bogus slug
    if (tenantConfigLoading) {
      return (
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-pulse text-center">
            <div className="h-8 bg-gray-200 rounded w-32 mx-auto mb-4"></div>
            <div className="h-4 bg-gray-200 rounded w-24 mx-auto"></div>
          </div>
        </div>
      );
    }
    // Config loaded but no slug (unexpected) — fall back to hiremath-organization
    return <Redirect to="/t/hiremath-organization/dashboard" />;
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