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
import { useOrganization, useOrgScopedApi } from "@/contexts/OrganizationContext";
import type { Employee } from "@shared/schema";

export default function Dashboard() {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [showAddEmployee, setShowAddEmployee] = useState(false);
  const [showCSVImport, setShowCSVImport] = useState(false);
  const { currentOrganization } = useOrganization();
  const { getEndpoint } = useOrgScopedApi();

  const { data: employees = [] } = useQuery<Employee[]>({
    queryKey: ["/api/employees", currentOrganization?.id],
    queryFn: () => fetch(getEndpoint("/api/employees")).then(res => res.json()),
  });

  // Auto-select first employee if none selected
  if (!selectedEmployeeId && employees.length > 0) {
    setSelectedEmployeeId(employees[0].id);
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

        {/* Employee Navigation */}
        <EmployeeTabs 
          employees={employees} 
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
