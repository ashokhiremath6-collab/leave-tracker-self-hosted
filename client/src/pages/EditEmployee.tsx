import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { ArrowLeft, Save } from "lucide-react";
import { Link, useParams, useLocation } from "wouter";
import { isUnauthorizedError } from "@/lib/authUtils";

const editEmployeeSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Valid email is required"),
  grossMonthlySalary: z.number().min(0, "Salary must be positive"),
  joinDate: z.string().min(1, "Join date is required"),
  active: z.boolean().default(true),
});

type EditEmployeeFormData = z.infer<typeof editEmployeeSchema>;

export default function EditEmployee() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Fetch existing employee data
  const { data: employee, isLoading } = useQuery({
    queryKey: ['/api/employees', id],
  });

  const form = useForm<EditEmployeeFormData>({
    resolver: zodResolver(editEmployeeSchema),
    defaultValues: {
      name: "",
      email: "",
      grossMonthlySalary: 0,
      joinDate: "",
      active: true,
    },
  });

  // Update form when employee data loads
  useEffect(() => {
    if (employee) {
      form.reset({
        name: employee.name,
        email: employee.email,
        grossMonthlySalary: employee.grossMonthlySalary,
        joinDate: employee.joinDate,
        active: employee.active,
      });
    }
  }, [employee, form]);

  const updateEmployeeMutation = useMutation({
    mutationFn: async (data: EditEmployeeFormData) => {
      return await apiRequest("PUT", `/api/employees/${id}`, data);
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Employee updated successfully",
      });
      queryClient.invalidateQueries({ queryKey: ['/api/employees'] });
      queryClient.invalidateQueries({ queryKey: ['/api/employees', id] });
      setLocation(`/admin/employees/${id}`);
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
        description: error.message || "Failed to update employee",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: EditEmployeeFormData) => {
    updateEmployeeMutation.mutate(data);
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-64 mb-4"></div>
          <div className="h-96 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Employee Not Found</h1>
          <Link href="/admin/employees">
            <Button>Back to Employees</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center mb-6">
        <Button asChild variant="ghost" className="mr-4" data-testid="button-back">
          <Link href={`/admin/employees/${id}`}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Employee
          </Link>
        </Button>
        <h1 className="text-3xl font-bold text-gray-900">Edit Employee</h1>
      </div>

      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Employee Information</CardTitle>
          <CardDescription>
            Update employee details below
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name *</Label>
                <Input
                  id="name"
                  {...form.register("name")}
                  placeholder="Enter employee's full name"
                  data-testid="input-name"
                />
                {form.formState.errors.name && (
                  <p className="text-sm text-red-600" data-testid="error-name">
                    {form.formState.errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email Address *</Label>
                <Input
                  id="email"
                  type="email"
                  {...form.register("email")}
                  placeholder="Enter email address"
                  data-testid="input-email"
                />
                {form.formState.errors.email && (
                  <p className="text-sm text-red-600" data-testid="error-email">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="grossMonthlySalary">Monthly Salary (₹) *</Label>
                <Input
                  id="grossMonthlySalary"
                  type="number"
                  {...form.register("grossMonthlySalary", { valueAsNumber: true })}
                  placeholder="Enter monthly salary"
                  data-testid="input-salary"
                />
                {form.formState.errors.grossMonthlySalary && (
                  <p className="text-sm text-red-600" data-testid="error-salary">
                    {form.formState.errors.grossMonthlySalary.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="joinDate">Join Date *</Label>
                <Input
                  id="joinDate"
                  {...form.register("joinDate")}
                  placeholder="DD/MM/YYYY"
                  data-testid="input-join-date"
                />
                {form.formState.errors.joinDate && (
                  <p className="text-sm text-red-600" data-testid="error-join-date">
                    {form.formState.errors.joinDate.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <Button 
                type="submit" 
                disabled={updateEmployeeMutation.isPending}
                data-testid="button-save"
              >
                <Save className="h-4 w-4 mr-2" />
                {updateEmployeeMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
              <Button asChild variant="outline" data-testid="button-cancel">
                <Link href={`/admin/employees/${id}`}>
                  Cancel
                </Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}