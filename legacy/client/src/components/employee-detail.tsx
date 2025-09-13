import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Edit, Trash2 } from "lucide-react";
import { calculateLeaveStats, calculateSalaryDeduction } from "@/lib/leave-calculator";
import { formatDateForInput } from "@/lib/date-utils";
import AddLeaveModal from "./add-leave-modal";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { LeaveRecord, Employee } from "@shared/schema";

interface EmployeeDetailProps {
  employeeId: string;
}

export default function EmployeeDetail({ employeeId }: EmployeeDetailProps) {
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [showAddLeave, setShowAddLeave] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRecord | null>(null);
  const currentYear = new Date().getFullYear();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: employee } = useQuery<Employee>({
    queryKey: ["/api/employees", employeeId],
  });

  const { data: currentYearLeaves = [] } = useQuery<LeaveRecord[]>({
    queryKey: ["/api/employees", employeeId, "leaves", currentYear],
    queryFn: () => fetch(`/api/employees/${employeeId}/leaves?year=${currentYear}`).then(res => res.json()),
  });

  const { data: selectedYearLeaves = [] } = useQuery<LeaveRecord[]>({
    queryKey: ["/api/employees", employeeId, "leaves", selectedYear],
    queryFn: () => fetch(`/api/employees/${employeeId}/leaves?year=${selectedYear}`).then(res => res.json()),
    enabled: selectedYear !== currentYear,
  });

  const deleteLeave = useMutation({
    mutationFn: (leaveId: string) => apiRequest("DELETE", `/api/leaves/${leaveId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees", employeeId, "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Success", description: "Leave record deleted successfully" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete leave record", variant: "destructive" });
    },
  });

  if (!employee) {
    return <div className="text-center py-8">Employee not found</div>;
  }

  const currentStats = calculateLeaveStats(currentYearLeaves);
  const selectedYearStats = selectedYear === currentYear ? currentStats : calculateLeaveStats(selectedYearLeaves);
  const deductionAmount = calculateSalaryDeduction(employee.grossMonthlySalary, currentStats.excessDays);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const handleDeleteLeave = (leaveId: string) => {
    if (confirm("Are you sure you want to delete this leave record?")) {
      deleteLeave.mutate(leaveId);
    }
  };

  const availableYears = Array.from(
    new Set([
      ...currentYearLeaves.map(l => l.year),
      ...selectedYearLeaves.map(l => l.year),
      currentYear,
      currentYear - 1,
      currentYear - 2,
    ])
  ).sort((a, b) => b - a);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Employee Info Card */}
      <div className="lg:col-span-1">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-xl font-semibold text-foreground" data-testid="employee-name">
                  {employee.name}
                </h2>
                <p className="text-sm text-muted-foreground" data-testid="employee-email">
                  {employee.email}
                </p>
              </div>
              <Button variant="ghost" size="sm">
                <Edit className="h-4 w-4" />
              </Button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-muted-foreground">Gross Monthly Salary</label>
                <p className="text-lg font-semibold text-foreground" data-testid="employee-salary">
                  {formatCurrency(employee.grossMonthlySalary)}
                </p>
              </div>
              
              <div>
                <label className="text-sm font-medium text-muted-foreground">Join Date</label>
                <p className="text-sm text-foreground" data-testid="employee-join-date">
                  {employee.joinDate}
                </p>
              </div>
              
              <div>
                <label className="text-sm font-medium text-muted-foreground">Employee ID</label>
                <p className="text-sm text-foreground" data-testid="employee-id">
                  {employee.id.slice(0, 8)}
                </p>
              </div>
            </div>
            
            <div className="mt-6 pt-6 border-t border-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-muted-foreground">
                  Leave Balance ({currentYear})
                </span>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-foreground">Annual Allowance</span>
                  <span className="text-sm font-medium text-foreground">30 days</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-foreground">Used</span>
                  <span className={`text-sm font-medium ${!currentStats.isWithinLimit ? 'text-destructive' : 'text-foreground'}`}>
                    {currentStats.totalDays} days
                  </span>
                </div>
                {currentStats.excessDays > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-sm text-foreground">Excess</span>
                      <span className="text-sm font-medium text-destructive">
                        {currentStats.excessDays} days
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t">
                      <span className="text-sm font-medium text-foreground">Deduction</span>
                      <span className="text-sm font-medium text-destructive">
                        {formatCurrency(deductionAmount)}
                      </span>
                    </div>
                  </>
                )}
                {currentStats.isWithinLimit && (
                  <div className="flex justify-between">
                    <span className="text-sm text-foreground">Remaining</span>
                    <span className="text-sm font-medium text-green-600">
                      {currentStats.remainingDays} days
                    </span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Leave Records */}
      <div className="lg:col-span-2 space-y-6">
        
        {/* Current Year Section */}
        <Card>
          <div className="px-6 py-4 border-b border-border">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-foreground">
                Leave Records - {currentYear}
              </h3>
              <Button onClick={() => setShowAddLeave(true)} data-testid="button-add-leave">
                <Plus className="mr-2 h-4 w-4" />
                Add Leave
              </Button>
            </div>
          </div>
          
          <CardContent className="p-6">
            {currentYearLeaves.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No leave records for {currentYear}
              </div>
            ) : (
              <div className="space-y-4">
                {currentYearLeaves.map((leave) => (
                  <div
                    key={leave.id}
                    className={`flex items-center justify-between p-4 rounded-lg ${
                      currentStats.totalDays > 30 ? 'bg-red-50 border border-red-200' : 'bg-muted/50'
                    }`}
                  >
                    <div className="flex-1">
                      <div className="flex items-center space-x-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="text-sm font-medium text-foreground">
                              {leave.startDate} to {leave.endDate}
                            </p>
                            <Badge 
                              variant={
                                (leave as any).leaveType === 'sick' ? 'destructive' : 
                                (leave as any).leaveType === 'casual' ? 'default' : 
                                'secondary'
                              }
                            >
                              {(leave as any).leaveType === 'annual' ? 'Annual' : 
                               (leave as any).leaveType === 'sick' ? 'Sick' : 
                               (leave as any).leaveType === 'casual' ? 'Casual' : 'Annual'}
                            </Badge>
                          </div>
                          {leave.reason && (
                            <p className="text-xs text-muted-foreground">{leave.reason}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-medium ${
                            currentStats.totalDays > 30 ? 'text-destructive' : 'text-foreground'
                          }`}>
                            {leave.daysCount} days
                          </p>
                          {currentStats.totalDays > 30 && (
                            <p className="text-xs text-destructive">Exceeds allowance</p>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingLeave(leave)}
                        data-testid={`button-edit-leave-${leave.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteLeave(leave.id)}
                        data-testid={`button-delete-leave-${leave.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            {/* Summary Card */}
            {currentYearLeaves.length > 0 && (
              <div className={`mt-6 p-4 rounded-lg ${
                currentStats.isWithinLimit 
                  ? 'bg-green-50 border border-green-200' 
                  : 'bg-red-50 border border-red-200'
              }`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className={`text-sm font-medium ${
                      currentStats.isWithinLimit ? 'text-green-900' : 'text-red-900'
                    }`}>
                      Year-to-Date Summary
                    </h4>
                    <p className={`text-xs ${
                      currentStats.isWithinLimit ? 'text-green-700' : 'text-red-700'
                    }`}>
                      {currentStats.isWithinLimit 
                        ? 'Within annual allowance' 
                        : 'Leave exceeded annual allowance'
                      }
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${
                      currentStats.isWithinLimit ? 'text-green-900' : 'text-red-900'
                    }`}>
                      {currentStats.totalDays} days used
                    </p>
                    {!currentStats.isWithinLimit && (
                      <p className="text-sm text-red-700">
                        {formatCurrency(deductionAmount)} deduction
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Previous Years Section */}
        <Card>
          <div className="px-6 py-4 border-b border-border">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-foreground">Previous Years</h3>
              <Select
                value={selectedYear.toString()}
                onValueChange={(value) => setSelectedYear(parseInt(value))}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.filter(year => year !== currentYear).map((year) => (
                    <SelectItem key={year} value={year.toString()}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <CardContent className="p-6">
            {selectedYear === currentYear ? (
              <div className="text-center py-8 text-muted-foreground">
                Select a previous year to view history
              </div>
            ) : selectedYearLeaves.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No leave records for {selectedYear}
              </div>
            ) : (
              <>
                <div className="space-y-4">
                  {selectedYearLeaves.map((leave) => (
                    <div
                      key={leave.id}
                      className="flex items-center justify-between p-4 bg-muted/30 rounded-lg"
                    >
                      <div className="flex-1">
                        <div className="flex items-center space-x-4">
                          <div>
                            <p className="text-sm font-medium text-muted-foreground">
                              {leave.startDate} to {leave.endDate}
                            </p>
                            {leave.reason && (
                              <p className="text-xs text-muted-foreground">{leave.reason}</p>
                            )}
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-medium text-muted-foreground">
                              {leave.daysCount} days
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className={`mt-6 p-4 rounded-lg ${
                  selectedYearStats.isWithinLimit 
                    ? 'bg-green-50 border border-green-200' 
                    : 'bg-red-50 border border-red-200'
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className={`text-sm font-medium ${
                        selectedYearStats.isWithinLimit ? 'text-green-900' : 'text-red-900'
                      }`}>
                        {selectedYear} Summary
                      </h4>
                      <p className={`text-xs ${
                        selectedYearStats.isWithinLimit ? 'text-green-700' : 'text-red-700'
                      }`}>
                        {selectedYearStats.isWithinLimit 
                          ? 'Within annual allowance' 
                          : 'Exceeded annual allowance'
                        }
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`text-lg font-bold ${
                        selectedYearStats.isWithinLimit ? 'text-green-900' : 'text-red-900'
                      }`}>
                        {selectedYearStats.totalDays} days used
                      </p>
                      {selectedYearStats.isWithinLimit ? (
                        <p className="text-sm text-green-700">No deduction</p>
                      ) : (
                        <p className="text-sm text-red-700">
                          {formatCurrency(calculateSalaryDeduction(employee.grossMonthlySalary, selectedYearStats.excessDays))} deduction
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
      
      {/* Add Leave Modal */}
      <AddLeaveModal
        open={showAddLeave || !!editingLeave}
        onOpenChange={(open) => {
          if (!open) {
            setShowAddLeave(false);
            setEditingLeave(null);
          }
        }}
        employeeId={employeeId}
        employee={employee}
        editingLeave={editingLeave}
      />
    </div>
  );
}
