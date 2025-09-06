import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Mail, User, Banknote } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { isUnauthorizedError } from "@/lib/authUtils";
import EmployeeLeaves from "@/components/employee-leaves";
import type { Employee } from "@shared/schema";

export default function EmployeeProfile() {
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading } = useAuth();

  // Get employee data based on user email
  const { data: employees } = useQuery<Employee[]>({
    queryKey: ["/api/employees"],
    enabled: isAuthenticated && user?.role === "admin",
  });

  // Find current user's employee record
  const employee = employees?.find(emp => emp.email === user?.email);

  // Redirect to home if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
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
  }, [isAuthenticated, isLoading, toast]);

  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="pt-6">
            <p className="text-center text-muted-foreground">
              No employee record found for your account. Please contact admin.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6" data-testid="employee-profile">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">My Profile</h1>
        <p className="text-muted-foreground">Manage your personal information and leave records</p>
      </div>

      <Tabs defaultValue="personal-info" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="personal-info" data-testid="tab-personal-info">Personal Info</TabsTrigger>
          <TabsTrigger value="my-leaves" data-testid="tab-my-leaves">My Leaves</TabsTrigger>
        </TabsList>

        <TabsContent value="personal-info" className="space-y-6">
          <Card data-testid="card-personal-info">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Personal Information
              </CardTitle>
              <CardDescription>Your profile details and employment information</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Full Name</label>
                  <p className="text-lg font-semibold" data-testid="text-employee-name">{employee.name}</p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Email Address</label>
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <p data-testid="text-employee-email">{employee.email}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Join Date</label>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-muted-foreground" />
                    <p data-testid="text-employee-join-date">{employee.joinDate}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Monthly Salary</label>
                  <div className="flex items-center gap-2">
                    <Banknote className="h-4 w-4 text-muted-foreground" />
                    <p data-testid="text-employee-salary">₹{employee.grossMonthlySalary.toLocaleString()}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Status</label>
                  <Badge variant={employee.active ? "default" : "secondary"} data-testid="badge-employee-status">
                    {employee.active ? "Active" : "Inactive"}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Role</label>
                  <Badge variant="outline" data-testid="badge-user-role">
                    {user?.role === "admin" ? "Administrator" : "Employee"}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="my-leaves" className="space-y-6">
          <EmployeeLeaves employeeId={employee.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}