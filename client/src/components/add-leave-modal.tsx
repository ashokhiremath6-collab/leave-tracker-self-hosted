import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { formatDateForInput, formatInputDate } from "@/lib/date-utils";
import { calculateLeaveDaysFromStrings } from "@/lib/leave-calculator";
import type { Employee, LeaveRecord } from "@shared/schema";

const leaveFormSchema = z.object({
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().min(1, "End date is required"),
  leaveType: z.enum(["annual", "sick", "casual"]).default("annual"),
  reason: z.string().optional(),
}).refine((data) => {
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  return start <= end;
}, {
  message: "End date must be after or same as start date",
  path: ["endDate"],
});

interface AddLeaveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employeeId: string;
  employee: Employee;
  editingLeave?: LeaveRecord | null;
}

export default function AddLeaveModal({ 
  open, 
  onOpenChange, 
  employeeId, 
  employee, 
  editingLeave 
}: AddLeaveModalProps) {
  const [calculatedDays, setCalculatedDays] = useState(0);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(leaveFormSchema),
    defaultValues: {
      startDate: "",
      endDate: "",
      leaveType: "annual",
      reason: "",
    },
  });

  const { watch, setValue, reset } = form;
  const startDate = watch("startDate");
  const endDate = watch("endDate");

  useEffect(() => {
    if (editingLeave) {
      setValue("startDate", formatDateForInput(editingLeave.startDate));
      setValue("endDate", formatDateForInput(editingLeave.endDate));
      setValue("leaveType", (editingLeave.leaveType || "annual") as "annual" | "sick" | "casual");
      setValue("reason", editingLeave.reason || "");
    } else {
      reset();
    }
  }, [editingLeave, setValue, reset]);

  useEffect(() => {
    if (startDate && endDate) {
      const start = formatInputDate(startDate);
      const end = formatInputDate(endDate);
      const days = calculateLeaveDaysFromStrings(start, end);
      setCalculatedDays(days);
    } else {
      setCalculatedDays(0);
    }
  }, [startDate, endDate]);

  const createLeave = useMutation({
    mutationFn: (data: any) => apiRequest("POST", `/api/employees/${employeeId}/leaves`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees", employeeId, "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Success", description: "Leave record created successfully" });
      onOpenChange(false);
      reset();
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to create leave record", 
        variant: "destructive" 
      });
    },
  });

  const updateLeave = useMutation({
    mutationFn: (data: any) => apiRequest("PUT", `/api/leaves/${editingLeave?.id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/employees", employeeId, "leaves"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Success", description: "Leave record updated successfully" });
      onOpenChange(false);
      reset();
    },
    onError: (error: any) => {
      toast({ 
        title: "Error", 
        description: error.message || "Failed to update leave record", 
        variant: "destructive" 
      });
    },
  });

  const onSubmit = (data: any) => {
    const formattedData = {
      startDate: formatInputDate(data.startDate),
      endDate: formatInputDate(data.endDate),
      leaveType: data.leaveType,
      reason: data.reason || null,
    };

    if (editingLeave) {
      updateLeave.mutate(formattedData);
    } else {
      createLeave.mutate(formattedData);
    }
  };

  const currentYear = new Date().getFullYear();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editingLeave ? "Edit Leave Period" : "Add Leave Period"}
          </DialogTitle>
        </DialogHeader>
        
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <Label>Employee</Label>
            <Input 
              value={employee.name} 
              readOnly 
              className="bg-muted text-muted-foreground"
              data-testid="input-employee-name"
            />
          </div>
          
          <div>
            <Label htmlFor="startDate">Start Date</Label>
            <Input
              id="startDate"
              type="date"
              {...form.register("startDate")}
              data-testid="input-start-date"
            />
            {form.formState.errors.startDate && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.startDate.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="endDate">End Date</Label>
            <Input
              id="endDate"
              type="date"
              {...form.register("endDate")}
              data-testid="input-end-date"
            />
            {form.formState.errors.endDate && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.endDate.message}
              </p>
            )}
          </div>
          
          {/* Leave Type Selection */}
          <div>
            <Label htmlFor="leaveType">Leave Type</Label>
            <Select
              value={form.watch("leaveType") || "annual"}
              onValueChange={(value) => {
                if (["annual", "sick", "casual"].includes(value)) {
                  form.setValue("leaveType", value as "annual" | "sick" | "casual");
                }
              }}
            >
              <SelectTrigger data-testid="select-leave-type">
                <SelectValue placeholder="Select leave type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="annual">Annual Leave</SelectItem>
                <SelectItem value="sick">Sick Leave</SelectItem>
                <SelectItem value="casual">Casual Leave</SelectItem>
              </SelectContent>
            </Select>
            {form.formState.errors.leaveType && (
              <p className="text-sm text-destructive mt-1">
                {form.formState.errors.leaveType.message}
              </p>
            )}
          </div>
          
          <div>
            <Label htmlFor="reason">Reason (Optional)</Label>
            <Input
              id="reason"
              placeholder="e.g., Family emergency, Medical appointment"
              {...form.register("reason")}
              data-testid="input-reason"
            />
          </div>
          
          <div className="p-3 bg-muted rounded-md">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Calculated Days:</span>
              <span className="font-medium text-foreground" data-testid="calculated-days">
                {calculatedDays} days
              </span>
            </div>
          </div>
          
          <div className="flex space-x-3 pt-4">
            <Button 
              type="button" 
              variant="outline" 
              className="flex-1"
              onClick={() => onOpenChange(false)}
              data-testid="button-cancel"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              className="flex-1"
              disabled={createLeave.isPending || updateLeave.isPending}
              data-testid="button-save-leave"
            >
              {createLeave.isPending || updateLeave.isPending 
                ? "Saving..." 
                : editingLeave ? "Update Leave" : "Add Leave"
              }
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
