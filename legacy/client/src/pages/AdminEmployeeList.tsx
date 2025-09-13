import { useState, useEffect } from "react";
import { Link } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { getQueryFn } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  Users, 
  Search, 
  Eye, 
  Edit, 
  PlusCircle,
  Mail,
  Calendar,
  Banknote
} from "lucide-react";
import { isUnauthorizedError } from "@/lib/authUtils";
import { useOrganization, useOrgScopedApi } from "@/contexts/OrganizationContext";
import type { EmployeeWithOrganization } from "@shared/schema";

export default function AdminEmployeeList() {
  const { toast } = useToast();
  const { user, isAuthenticated, isLoading, isAdmin, isSuperAdmin } = useAuth();
  const { currentOrganization, isLoading: orgLoading } = useOrganization();
  const { getEndpoint } = useOrgScopedApi();
  const [searchTerm, setSearchTerm] = useState("");
  const [filteredEmployees, setFilteredEmployees] = useState<EmployeeWithOrganization[]>([]);

  // Fetch all employees (admin only) - wait for organization context to prevent data leaks
  const { data: employees = [], isLoading: employeesLoading } = useQuery<EmployeeWithOrganization[]>({
    queryKey: [getEndpoint("/api/employees")],
    queryFn: getQueryFn({ on401: "throw" }),
    enabled: isAuthenticated && isAdmin && !orgLoading && (!!currentOrganization || isSuperAdmin),
  });

  // Filter employees based on search term
  useEffect(() => {
    if (!employees) return;
    
    const filtered = employees.filter(employee =>
      employee.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.email.toLowerCase().includes(searchTerm.toLowerCase())
    );
    setFilteredEmployees(filtered);
  }, [employees, searchTerm]);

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
  }, [isAuthenticated, isLoading, isAdmin]);

  if (isLoading || orgLoading || employeesLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6" data-testid="admin-employee-list">
      <div className="mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
              Employee Management
            </h1>
            <p className="text-muted-foreground">
              Manage employee profiles and access their leave records
            </p>
          </div>
          <Button asChild data-testid="button-add-employee">
            <Link href="/admin/employees/new">
              <PlusCircle className="h-4 w-4 mr-2" />
              Add Employee
            </Link>
          </Button>
        </div>
      </div>

      {/* Search and Filter */}
      <Card className="mb-6" data-testid="card-search">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" />
            Search Employees
          </CardTitle>
          <CardDescription>Find employees by name or email address</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
              data-testid="input-search"
            />
          </div>
        </CardContent>
      </Card>

      {/* Employee Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card data-testid="card-total-employees">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Employees</p>
                <p className="text-2xl font-bold" data-testid="text-total-employees">
                  {employees.length}
                </p>
              </div>
              <Users className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-active-employees">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Active Employees</p>
                <p className="text-2xl font-bold text-green-600" data-testid="text-active-employees">
                  {employees.filter(emp => emp.active).length}
                </p>
              </div>
              <Users className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-search-results">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Search Results</p>
                <p className="text-2xl font-bold" data-testid="text-search-results">
                  {filteredEmployees.length}
                </p>
              </div>
              <Search className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Employee List */}
      <Card data-testid="card-employee-list">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Employees ({filteredEmployees.length})
          </CardTitle>
          <CardDescription>
            {searchTerm ? `Search results for "${searchTerm}"` : "All employees in the system"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredEmployees.length === 0 ? (
            <div className="text-center py-8">
              <Users className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-4">
                {searchTerm ? "No employees found matching your search" : "No employees found"}
              </p>
              <Button asChild variant="outline" data-testid="button-add-first-employee">
                <Link href="/admin/employees/new">
                  <PlusCircle className="h-4 w-4 mr-2" />
                  Add First Employee
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredEmployees.map((employee) => (
                <div
                  key={employee.id}
                  className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                  data-testid={`employee-card-${employee.id}`}
                >
                  <div className="flex items-center gap-4">
                    <Avatar data-testid={`avatar-${employee.id}`}>
                      <AvatarFallback>
                        {employee.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold" data-testid={`text-employee-name-${employee.id}`}>
                          {employee.name}
                        </h3>
                        <Badge 
                          variant={employee.active ? "default" : "secondary"}
                          data-testid={`badge-status-${employee.id}`}
                        >
                          {employee.active ? "Active" : "Inactive"}
                        </Badge>
                        <Badge 
                          variant={employee.organizationName === "Supriya Employees" ? "secondary" : "outline"}
                          data-testid={`badge-organization-${employee.id}`}
                        >
                          {employee.organizationName === "Supriya Employees" ? "Supriya's Group" : "Main Organization"}
                        </Badge>
                      </div>
                      
                      <div className="flex items-center gap-4 text-sm text-muted-foreground">
                        <div className="flex items-center gap-1">
                          <Mail className="h-3 w-3" />
                          <span data-testid={`text-employee-email-${employee.id}`}>
                            {employee.email}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          <span data-testid={`text-employee-join-date-${employee.id}`}>
                            Joined {employee.joinDate}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Banknote className="h-3 w-3" />
                          <span data-testid={`text-employee-salary-${employee.id}`}>
                            ₹{employee.grossMonthlySalary.toLocaleString()}/month
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      data-testid={`button-view-employee-${employee.id}`}
                    >
                      <Link href={`/admin/employees/${employee.id}`}>
                        <Eye className="h-4 w-4 mr-1" />
                        View
                      </Link>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      asChild
                      data-testid={`button-edit-employee-${employee.id}`}
                    >
                      <Link href={`/admin/employees/${employee.id}/edit`}>
                        <Edit className="h-4 w-4 mr-1" />
                        Edit
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}