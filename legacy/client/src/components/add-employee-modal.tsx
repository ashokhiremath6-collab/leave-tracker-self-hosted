import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertEmployeeFormSchema } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/date-utils";
import type { InsertEmployeeForm, InsertEmployee } from "@shared/schema";

interface AddEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AddEmployeeModal({ open, onOpenChange }: AddEmployeeModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<InsertEmployeeForm>({
    resolver: zodResolver(insertEmployeeFormSchema),
    defaultValues: {
      name: "",
      email: "",
      grossMonthlySalary: 0,
      joinDate: "",
    },
  });

  const createEmployee = useMutation({
    mutationFn: (data: InsertEmployee) => apiRequest("POST", "/api/employees", data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Success", description: "Employee created successfully" });
      onOpenChange(false);
      form.reset();
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to create employee", 
        variant: "destructive" 
      });
    },
  });

  const onSubmit = (data: InsertEmployeeForm) => {
    // Convert date from YYYY-MM-DD to DD/MM/YYYY format
    const joinDate = new Date(data.joinDate);
    const formattedData: InsertEmployee = {
      ...data,
      joinDate: formatDate(joinDate),
    };
    
    createEmployee.mutate(formattedData);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Employee</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="name">Full Name</Label>
            <Input
              id="name"
              {...form.register("name")}
              placeholder="Enter employee name"
              data-testid="input-employee-name"
            />
            {form.formState.errors.name && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="email">Email Address</Label>
            <Input
              id="email"
              type="email"
              {...form.register("email")}
              placeholder="employee@company.com"
              data-testid="input-employee-email"
            />
            {form.formState.errors.email && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.email.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="grossMonthlySalary">Gross Monthly Salary (₹)</Label>
            <Input
              id="grossMonthlySalary"
              type="number"
              {...form.register("grossMonthlySalary", { valueAsNumber: true })}
              placeholder="45000"
              data-testid="input-employee-salary"
            />
            {form.formState.errors.grossMonthlySalary && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.grossMonthlySalary.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="joinDate">Join Date</Label>
            <Input
              id="joinDate"
              type="date"
              {...form.register("joinDate")}
              data-testid="input-employee-join-date"
            />
            {form.formState.errors.joinDate && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.joinDate.message}
              </p>
            )}
          </div>
          
          <div className="flex space-x-3 pt-4">
            <Button 
              type="button" 
              variant="outline" 
              className="flex-1"
              onClick={() => onOpenChange(false)}
              data-testid="button-cancel-employee"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              className="flex-1"
              disabled={createEmployee.isPending}
              data-testid="button-save-employee"
            >
              {createEmployee.isPending ? "Creating..." : "Add Employee"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
