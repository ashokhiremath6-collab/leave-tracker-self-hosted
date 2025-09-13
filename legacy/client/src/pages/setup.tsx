import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar, CheckCircle, Settings, Users } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

const setupSchema = z.object({
  organizationName: z.string().min(1, "Organization name is required"),
  annualLeaveLimit: z.number().int().min(1).max(365).default(30),
  workingDaysPerMonth: z.number().int().min(1).max(31).default(26),
  timezone: z.string().default("Asia/Kolkata"),
});

type SetupForm = z.infer<typeof setupSchema>;

export default function Setup() {
  const [step, setStep] = useState(1);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: initStatus } = useQuery({
    queryKey: ["/api/init/status"],
  });

  const form = useForm<SetupForm>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      organizationName: "My Organization",
      annualLeaveLimit: 30,
      workingDaysPerMonth: 26,
      timezone: "Asia/Kolkata",
    },
  });

  const setupMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/init/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "System Initialized",
        description: "You are now the administrator of this Leave Tracker instance.",
      });
      setStep(2);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    },
    onError: (error) => {
      toast({
        title: "Setup Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const configMutation = useMutation({
    mutationFn: async (data: SetupForm) => {
      const response = await fetch("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Configuration Saved",
        description: "Your organization settings have been configured successfully.",
      });
      setStep(3);
      queryClient.invalidateQueries({ queryKey: ["/api/config"] });
    },
    onError: (error) => {
      toast({
        title: "Configuration Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleInitialize = () => {
    setupMutation.mutate();
  };

  const handleConfigSubmit = (data: SetupForm) => {
    configMutation.mutate(data);
  };

  const handleComplete = () => {
    window.location.href = "/";
  };

  if (!(initStatus as any)?.needsInitialization) {
    // Redirect to main app if already initialized
    window.location.href = "/";
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        {/* Progress indicator */}
        <div className="flex justify-center mb-8">
          <div className="flex items-center space-x-4">
            <div className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= 1 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <Users className="w-4 h-4" />
            </div>
            <div className={`h-1 w-16 ${step >= 2 ? 'bg-primary' : 'bg-muted'}`} />
            <div className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= 2 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <Settings className="w-4 h-4" />
            </div>
            <div className={`h-1 w-16 ${step >= 3 ? 'bg-primary' : 'bg-muted'}`} />
            <div className={`flex items-center justify-center w-8 h-8 rounded-full ${step >= 3 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
              <CheckCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {step === 1 && (
          <Card className="shadow-xl border-0">
            <CardHeader className="text-center space-y-4">
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
                <Calendar className="w-8 h-8 text-primary" />
              </div>
              <CardTitle className="text-3xl font-bold">Welcome to Leave Tracker</CardTitle>
              <CardDescription className="text-lg">
                Let's set up your self-hosted leave management system. You'll be the administrator of this instance.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-6">
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-green-100 dark:bg-green-900 rounded-lg flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6 text-green-600 dark:text-green-400" />
                  </div>
                  <h3 className="font-semibold">Manage Employees</h3>
                  <p className="text-sm text-muted-foreground">Add and track your team members</p>
                </div>
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900 rounded-lg flex items-center justify-center mx-auto">
                    <Calendar className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                  </div>
                  <h3 className="font-semibold">Track Leave</h3>
                  <p className="text-sm text-muted-foreground">Monitor leave usage and balances</p>
                </div>
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900 rounded-lg flex items-center justify-center mx-auto">
                    <Settings className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                  </div>
                  <h3 className="font-semibold">Calculate Deductions</h3>
                  <p className="text-sm text-muted-foreground">Automatic salary deduction calculations</p>
                </div>
              </div>
              <Button 
                onClick={handleInitialize} 
                disabled={setupMutation.isPending}
                className="w-full"
                size="lg"
                data-testid="button-initialize-system"
              >
                {setupMutation.isPending ? "Setting up..." : "Initialize System & Become Admin"}
              </Button>
            </CardContent>
          </Card>
        )}

        {step === 2 && (
          <Card className="shadow-xl border-0">
            <CardHeader>
              <CardTitle className="text-2xl">Configure Your Organization</CardTitle>
              <CardDescription>
                Set up your organization's leave policies and preferences
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(handleConfigSubmit)} className="space-y-6">
                  <FormField
                    control={form.control}
                    name="organizationName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Organization Name</FormLabel>
                        <FormControl>
                          <Input 
                            {...field} 
                            placeholder="Enter your organization name"
                            data-testid="input-organization-name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="annualLeaveLimit"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Annual Leave Limit (days)</FormLabel>
                          <FormControl>
                            <Input 
                              {...field} 
                              type="number"
                              onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                              data-testid="input-annual-leave-limit"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="workingDaysPerMonth"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Working Days per Month</FormLabel>
                          <FormControl>
                            <Input 
                              {...field} 
                              type="number"
                              onChange={(e) => field.onChange(parseInt(e.target.value) || 0)}
                              data-testid="input-working-days-per-month"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="timezone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Timezone</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-timezone">
                              <SelectValue placeholder="Select timezone" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Asia/Kolkata">Asia/Kolkata (Indian Standard Time)</SelectItem>
                            <SelectItem value="America/New_York">America/New_York (Eastern Time)</SelectItem>
                            <SelectItem value="America/Los_Angeles">America/Los_Angeles (Pacific Time)</SelectItem>
                            <SelectItem value="Europe/London">Europe/London (GMT)</SelectItem>
                            <SelectItem value="Europe/Berlin">Europe/Berlin (Central European Time)</SelectItem>
                            <SelectItem value="Asia/Tokyo">Asia/Tokyo (Japan Standard Time)</SelectItem>
                            <SelectItem value="Australia/Sydney">Australia/Sydney (Australian Eastern Time)</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="flex gap-4">
                    <Button 
                      type="button" 
                      variant="outline" 
                      onClick={() => setStep(1)}
                      className="flex-1"
                    >
                      Back
                    </Button>
                    <Button 
                      type="submit" 
                      disabled={configMutation.isPending}
                      className="flex-1"
                      data-testid="button-save-configuration"
                    >
                      {configMutation.isPending ? "Saving..." : "Save Configuration"}
                    </Button>
                  </div>
                </form>
              </Form>
            </CardContent>
          </Card>
        )}

        {step === 3 && (
          <Card className="shadow-xl border-0">
            <CardHeader className="text-center space-y-4">
              <div className="w-16 h-16 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <CardTitle className="text-3xl font-bold text-green-600 dark:text-green-400">Setup Complete!</CardTitle>
              <CardDescription className="text-lg">
                Your Leave Tracker system is now ready to use. You can start adding employees and tracking leave.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="bg-muted/50 rounded-lg p-4 space-y-2">
                <h3 className="font-semibold">What's next?</h3>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  <li>• Add your team members as employees</li>
                  <li>• Import existing leave records via CSV</li>
                  <li>• Start tracking leave usage and balances</li>
                  <li>• Monitor salary deductions for excess leave</li>
                </ul>
              </div>
              <Button 
                onClick={handleComplete}
                className="w-full"
                size="lg"
                data-testid="button-go-to-dashboard"
              >
                Go to Dashboard
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}