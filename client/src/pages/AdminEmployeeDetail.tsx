import { useEffect } from "react";
import { useParams, Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  ArrowLeft,
  User, 
  Calendar,
  Mail,
  Banknote,
  Edit,
  Settings
} from "lucide-react";
import EmployeeLeaves from "@/components/employee-leaves";
import { useOrganization, useOrgScopedApi } from "@/contexts/OrganizationContext";
import type { Employee } from "@shared/schema";

export default function AdminEmployeeDetail() {
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading, isAdmin } = useAuth();
  const { currentOrganization } = useOrganization();
  const { getEndpoint } = useOrgScopedApi();
  const params = useParams();
  const employeeId = params?.id;

  // Fetch employee data
  const { data: employee, isLoading: employeeLoading } = useQuery<Employee>({
    queryKey: ["/api/employees", employeeId, currentOrganization?.id],
    queryFn: () => fetch(getEndpoint(`/api/employees/${employeeId}`)).then(res => res.json()),
    enabled: isAuthenticated && isAdmin && !!employeeId,
  });

  // Redirect if not admin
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
    
    if (!isLoading && isAuthenticated && !isAdmin) {
      toast({
        title: "Access Denied",
        description: "Admin access required",
        variant: "destructive",
      });
      setTimeout(() => {
        window.location.href = "/";
      }, 500);
      return;
    }
  }, [isAuthenticated, isLoading, isAdmin, toast]);

  if (isLoading || employeeLoading) {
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
            <div className="text-center">
              <p className="text-muted-foreground mb-4">Employee not found</p>
              <Button asChild variant="outline">
                <Link href="/admin/employees">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back to Employee List
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6" data-testid="admin-employee-detail">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-4 mb-4">
          <Button variant="outline" size="sm" asChild data-testid="button-back">
            <Link href="/admin/employees">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Employee List
            </Link>
          </Button>
        </div>
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16" data-testid="avatar-employee">
              <AvatarFallback className="text-lg">
                {employee.name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div>
              <h1 className="text-3xl font-bold tracking-tight" data-testid="text-employee-name">
                {employee.name}
              </h1>
              <div className="flex items-center gap-2 mt-1">
                <Badge 
                  variant={employee.active ? "default" : "secondary"}
                  data-testid="badge-employee-status"
                >
                  {employee.active ? "Active" : "Inactive"}
                </Badge>
              </div>
            </div>
          </div>
          
          <Button asChild data-testid="button-edit-employee">
            <Link href={`/admin/employees/${employee.id}/edit`}>
              <Edit className="h-4 w-4 mr-2" />
              Edit Employee
            </Link>
          </Button>
        </div>
      </div>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="profile" data-testid="tab-profile">Profile Information</TabsTrigger>
          <TabsTrigger value="leaves" data-testid="tab-leaves">Leave Records</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6">
          <Card data-testid="card-employee-profile">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Employee Profile
              </CardTitle>
              <CardDescription>Complete employee information and employment details</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Full Name</label>
                  <p className="text-lg font-semibold" data-testid="text-profile-name">
                    {employee.name}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Email Address</label>
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <p data-testid="text-profile-email">{employee.email}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Join Date</label>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <p data-testid="text-profile-join-date">{employee.joinDate}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Monthly Salary</label>
                  <div className="flex items-center gap-2">
                    <Banknote className="h-4 w-4 text-muted-foreground" />
                    <p className="text-lg font-semibold text-green-600" data-testid="text-profile-salary">
                      ₹{employee.grossMonthlySalary.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Employment Status</label>
                  <Badge 
                    variant={employee.active ? "default" : "secondary"}
                    className="w-fit"
                    data-testid="badge-profile-status"
                  >
                    {employee.active ? "Active Employee" : "Inactive Employee"}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Employee ID</label>
                  <p className="text-sm text-muted-foreground font-mono" data-testid="text-profile-id">
                    {employee.id}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t">
                <div className="flex justify-between items-center">
                  <div>
                    <h3 className="font-semibold">Account Management</h3>
                    <p className="text-sm text-muted-foreground">
                      Manage employee account settings and permissions
                    </p>
                  </div>
                  <Button variant="outline" asChild data-testid="button-manage-account">
                    <Link href={`/admin/employees/${employee.id}/settings`}>
                      <Settings className="h-4 w-4 mr-2" />
                      Account Settings
                    </Link>
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves" className="space-y-6">
          <EmployeeLeaves employeeId={employee.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}