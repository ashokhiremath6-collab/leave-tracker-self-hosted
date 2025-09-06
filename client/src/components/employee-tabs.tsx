import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { EmployeeWithOrganization } from "@shared/schema";

interface EmployeeTabsProps {
  employees: EmployeeWithOrganization[];
  selectedEmployeeId: string;
  onSelectEmployee: (id: string) => void;
}

export default function EmployeeTabs({ employees, selectedEmployeeId, onSelectEmployee }: EmployeeTabsProps) {
  return (
    <Card className="mb-8">
      <div className="border-b border-border">
        <nav className="flex space-x-8 px-6 overflow-x-auto" aria-label="Employee Tabs">
          {employees.map((employee) => (
            <button
              key={employee.id}
              onClick={() => onSelectEmployee(employee.id)}
              className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap transition-colors ${
                selectedEmployeeId === employee.id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              }`}
              data-testid={`tab-employee-${employee.id}`}
            >
              <div className="flex flex-col items-center gap-1">
                <span>{employee.name}</span>
                <Badge 
                  variant={employee.organizationName === "Supriya Employees" ? "secondary" : "outline"}
                  className="text-xs"
                >
                  {employee.organizationName === "Supriya Employees" ? "Supriya" : "Main"}
                </Badge>
              </div>
            </button>
          ))}
        </nav>
      </div>
    </Card>
  );
}
