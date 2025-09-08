import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, Plus, Upload, Building2 } from "lucide-react";
import DashboardStats from "@/components/dashboard-stats";
import EmployeeTabs from "@/components/employee-tabs";
import EmployeeDetail from "@/components/employee-detail";
import AddEmployeeModal from "@/components/add-employee-modal";
import CSVImportModal from "@/components/csv-import-modal";
import type { EmployeeWithOrganization } from "@shared/schema";

export default function Dashboard() {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [selectedOrganization, setSelectedOrganization] = useState<string>("");
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showCSVImport, setShowCSVImport] = useState(false);

  const { data: employees = [] } = useQuery<EmployeeWithOrganization[]>({
    queryKey: ["/api/employees"],
  });

  const { data: organizationsData = [] } = useQuery<{id: string, name: string}[]>({
    queryKey: ["/api/organizations"],
  });

  // Group employees by organization
  const employeesByOrganization = employees.reduce((acc, employee) => {
    const orgName = employee.organizationName || "Unknown";
    if (!acc[orgName]) {
      acc[orgName] = [];
    }
    acc[orgName].push(employee);
    return acc;
  }, {} as Record<string, EmployeeWithOrganization[]>);

  // Get all accessible organizations (including those with 0 employees)
  const organizations = organizationsData.map(org => org.name);
  
  // Ensure all organizations have an entry in employeesByOrganization (even if empty)
  organizations.forEach(orgName => {
    if (!employeesByOrganization[orgName]) {
      employeesByOrganization[orgName] = [];
    }
  });
  
  // Auto-select first organization if none selected
  if (!selectedOrganization && organizations.length > 0) {
    setSelectedOrganization(organizations[0]);
  }

  // Get employees for selected organization
  const currentOrganizationEmployees = selectedOrganization ? employeesByOrganization[selectedOrganization] || [] : [];

  // Auto-select first employee in current organization if none selected or if selected employee is not in current org
  const selectedEmployeeInCurrentOrg = currentOrganizationEmployees.find(emp => emp.id === selectedEmployeeId);
  if (!selectedEmployeeInCurrentOrg && currentOrganizationEmployees.length > 0) {
    setSelectedEmployeeId(currentOrganizationEmployees[0].id);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <Calendar className="text-primary-foreground text-sm" />
              </div>
              <h1 className="text-xl font-semibold text-foreground">Leave Tracker</h1>
            </div>
            <div className="flex items-center space-x-4">
              <Button 
                variant="secondary" 
                onClick={() => setShowCSVImport(true)}
                data-testid="button-import-csv"
              >
                <Upload className="mr-2 h-4 w-4" />
                Import CSV
              </Button>
              <Button 
                onClick={() => setShowAddEmployee(true)}
                data-testid="button-add-employee"
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Employee
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Dashboard Overview */}
        <DashboardStats />

        {/* Organization Tabs */}
        {organizations.length > 1 && (
          <Card className="mb-6">
            <div className="border-b border-border">
              <nav className="flex space-x-8 px-6 overflow-x-auto" aria-label="Organization Tabs">
                {organizations.map((orgName) => (
                  <button
                    key={orgName}
                    onClick={() => setSelectedOrganization(orgName)}
                    className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors flex items-center gap-2 ${
                      selectedOrganization === orgName
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                    }`}
                    data-testid={`tab-organization-${orgName.replace(/\s+/g, '-').toLowerCase()}`}
                  >
                    <Building2 className="h-4 w-4" />
                    <span>{orgName}</span>
                    <Badge variant="outline" className="ml-1">
                      {employeesByOrganization[orgName].length}
                    </Badge>
                  </button>
                ))}
              </nav>
            </div>
          </Card>
        )}

        {/* Employee Navigation */}
        <EmployeeTabs 
          employees={currentOrganizationEmployees} 
          selectedEmployeeId={selectedEmployeeId}
          onSelectEmployee={setSelectedEmployeeId}
        />

        {/* Employee Detail View */}
        {selectedEmployeeId && (
          <EmployeeDetail employeeId={selectedEmployeeId} />
        )}
      </main>

      {/* Modals */}
      <AddEmployeeModal 
        open={showAddEmployee} 
        onOpenChange={setShowAddEmployee} 
      />
      
      <CSVImportModal 
        open={showCSVImport} 
        onOpenChange={setShowCSVImport} 
      />
    </div>
  );
}
