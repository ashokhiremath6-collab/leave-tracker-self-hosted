import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PlusCircle, Calendar, Trash2, AlertCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { calculateLeaveStats, calculateSalaryDeduction } from "@/lib/leave-calculator";
import AddLeaveModal from "@/components/add-leave-modal";
import { isUnauthorizedError } from "@/lib/authUtils";
import type { LeaveRecord, Employee } from "@shared/schema";

interface EmployeeLeavesProps {
  employeeId: string;
}

export default function EmployeeLeaves({ employeeId }: EmployeeLeavesProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const currentYear = new Date().getFullYear();
  const { user } = useAuth();
  
  // Check if current user is admin (can add/edit/delete leaves)
  const isAdmin = user?.role === 'super_admin' || user?.role === 'org_admin' || user?.role === 'admin';

  // Fetch employee data
  const { data: employee } = useQuery<Employee>({
    queryKey: [`/api/employees/${employeeId}`],
  });

  // Fetch current year leaves
  const { data: currentYearLeaves = [], isLoading } = useQuery<LeaveRecord[]>({
    queryKey: [`/api/employees/${employeeId}/leaves`, { year: currentYear }],
    queryFn: async () => {
      const response = await fetch(`/api/employees/${employeeId}/leaves?year=${currentYear}`);
      if (!response.ok) throw new Error('Failed to fetch leaves');
      return response.json();
    },
  });

  // Delete leave mutation
  const deleteLeaveMutation = useMutation({
    mutationFn: async (leaveId: string) => {
      const response = await fetch(`/api/leaves/${leaveId}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error('Failed to delete leave');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/employees/${employeeId}/leaves`] });
      toast({
        title: "Success",
        description: "Leave record deleted successfully",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Unauthorized",
          description: "You are logged out. Logging in again...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to delete leave record",
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="animate-pulse h-32 bg-gray-200 rounded"></div>
        <div className="animate-pulse h-64 bg-gray-200 rounded"></div>
      </div>
    );
  }

  const currentStats = calculateLeaveStats(currentYearLeaves);
  const salaryDeduction = employee ? calculateSalaryDeduction(employee.grossMonthlySalary, currentStats.excessDays) : 0;

  return (
    <div className="space-y-6" data-testid="employee-leaves">
      {/* Leave Statistics */}
      <Card data-testid="card-leave-stats">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Leave Summary {currentYear}
          </CardTitle>
          <CardDescription>Your annual leave statistics and balance</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Days Used</p>
              <p className="text-2xl font-bold" data-testid="text-days-used">{currentStats.totalDays}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Days Remaining</p>
              <p className="text-2xl font-bold text-green-600" data-testid="text-days-remaining">{currentStats.remainingDays}</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Excess Days</p>
              <p className={`text-2xl font-bold ${currentStats.excessDays > 0 ? 'text-red-600' : 'text-green-600'}`} data-testid="text-excess-days">
                {currentStats.excessDays}
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-muted-foreground">Salary Deduction</p>
              <p className={`text-2xl font-bold ${salaryDeduction > 0 ? 'text-red-600' : 'text-green-600'}`} data-testid="text-salary-deduction">
                ₹{salaryDeduction.toLocaleString()}
              </p>
            </div>
          </div>
          {currentStats.excessDays > 0 && (
            <div className="mt-4 p-3 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg">
              <div className="flex items-center gap-2 text-red-800 dark:text-red-200">
                <AlertCircle className="h-4 w-4" />
                <p className="text-sm font-medium">
                  You have exceeded the annual leave limit by {currentStats.excessDays} days.
                  This will result in a salary deduction of ₹{salaryDeduction.toLocaleString()}.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Leave Records */}
      <Card data-testid="card-leave-records">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Leave Records</CardTitle>
              <CardDescription>Your leave history for {currentYear}</CardDescription>
            </div>
            {isAdmin && (
              <Button onClick={() => setIsAddModalOpen(true)} data-testid="button-add-leave">
                <PlusCircle className="h-4 w-4 mr-2" />
                Add Leave
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {currentYearLeaves.length === 0 ? (
            <div className="text-center py-8">
              <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No leave records found for {currentYear}</p>
              {isAdmin && (
                <Button variant="outline" className="mt-4" onClick={() => setIsAddModalOpen(true)} data-testid="button-add-first-leave">
                  Add Your First Leave
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Group leave records by type */}
              {(() => {
                const groupedLeaves = currentYearLeaves.reduce((groups, leave) => {
                  const leaveType = (leave as any).leaveType || 'annual';
                  if (!groups[leaveType]) groups[leaveType] = [];
                  groups[leaveType].push(leave);
                  return groups;
                }, {} as Record<string, typeof currentYearLeaves>);

                const leaveTypeConfig = {
                  annual: { label: 'Annual Leave', variant: 'secondary' as const, icon: '🌴' },
                  sick: { label: 'Sick Leave', variant: 'destructive' as const, icon: '🏥' },
                  casual: { label: 'Casual Leave', variant: 'default' as const, icon: '📅' }
                };

                return Object.entries(groupedLeaves)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([leaveType, leaves]) => {
                    const config = leaveTypeConfig[leaveType as keyof typeof leaveTypeConfig];
                    const totalDays = leaves.reduce((sum, leave) => sum + leave.daysCount, 0);
                    
                    return (
                      <div key={leaveType} className="space-y-3">
                        <div className="flex items-center gap-3 pb-2 border-b border-border">
                          <span className="text-lg">{config?.icon}</span>
                          <h4 className="font-semibold text-foreground">{config?.label || leaveType}</h4>
                          <Badge variant={config?.variant || 'secondary'}>
                            {totalDays} days total
                          </Badge>
                        </div>
                        
                        <div className="space-y-2 pl-8">
                          {leaves
                            .sort((a, b) => new Date(a.startDate.split('/').reverse().join('-')).getTime() - 
                                          new Date(b.startDate.split('/').reverse().join('-')).getTime())
                            .map((leave) => (
                            <div
                              key={leave.id}
                              className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                              data-testid={`leave-record-${leave.id}`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-foreground" data-testid={`text-leave-dates-${leave.id}`}>
                                    {leave.startDate} to {leave.endDate}
                                  </span>
                                  <Badge variant="outline" data-testid={`badge-leave-days-${leave.id}`}>
                                    {leave.daysCount} days
                                  </Badge>
                                </div>
                                {leave.reason && (
                                  <p className="text-sm text-muted-foreground" data-testid={`text-leave-reason-${leave.id}`}>
                                    {leave.reason}
                                  </p>
                                )}
                              </div>
                              {isAdmin && (
                                <div className="flex gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => deleteLeaveMutation.mutate(leave.id)}
                                    disabled={deleteLeaveMutation.isPending}
                                    data-testid={`button-delete-leave-${leave.id}`}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  });
              })()}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modals */}
      {employee && isAdmin && (
        <AddLeaveModal
          open={isAddModalOpen}
          onOpenChange={setIsAddModalOpen}
          employeeId={employeeId}
          employee={employee}
        />
      )}
    </div>
  );
}