import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, getQueryFn } from "@/lib/queryClient";
import { 
  Building, 
  Users, 
  Calendar, 
  IndianRupee, 
  Plus, 
  Link as LinkIcon, 
  Copy, 
  Shield,
  Building2,
  UserCheck
} from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

// Types
interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  employeeCount?: number;
  onLeaveToday?: number;
}

interface InviteToken {
  id: string;
  token: string;
  organizationName: string;
  organizationSlug: string;
  isUsed: boolean;
  usedAt?: string;
  createdAt: string;
  expiresAt?: string;
}

interface SuperAdminStats {
  totalOrganizations: number;
  totalEmployees: number;
  totalOnLeave: number;
  totalDeductions: number;
}

// Form schemas
const createInviteSchema = z.object({
  organizationName: z.string().min(1, "Organization name is required"),
  organizationSlug: z.string()
    .min(1, "Organization slug is required")
    .regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
});

type CreateInviteFormData = z.infer<typeof createInviteSchema>;

export default function SuperAdminDashboard() {
  const { toast } = useToast();
  const { user, isSuperAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("overview");

  console.log("🚀 RENDER DEBUG - isSuperAdmin:", isSuperAdmin);
  console.log("🚀 RENDER DEBUG - user:", user);

  // Fetch super admin statistics
  const { data: stats, isLoading: statsLoading, refetch: refetchStats, error: statsError } = useQuery({
    queryKey: ["/api/super-admin/stats"],
    queryFn: getQueryFn({ on401: "throw" }),
    select: (json: any): SuperAdminStats => {
      console.log("🔍 SELECT DEBUG - Raw response:", json);
      const p = json?.data ?? json;
      console.log("🔍 SELECT DEBUG - Processed:", p);
      const result = {
        totalOrganizations: Number(p.totalOrganizations ?? 0),
        totalEmployees: Number(p.totalEmployees ?? 0),
        totalOnLeave: Number(p.totalOnLeave ?? p.onLeaveToday ?? 0),
        totalDeductions: Number(p.totalDeductions ?? 0)
      };
      console.log("🔍 SELECT DEBUG - Final result:", result);
      return result;
    },
    enabled: isSuperAdmin,
    staleTime: 0, // Always refetch to ensure fresh data
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });

  console.log("📊 COMPONENT DEBUG - stats:", stats);
  console.log("📊 COMPONENT DEBUG - statsLoading:", statsLoading);
  console.log("📊 COMPONENT DEBUG - statsError:", statsError);

  // Fetch all organizations
  const { data: organizations = [], isLoading: orgsLoading } = useQuery<Organization[]>({
    queryKey: ["/api/super-admin/organizations"],
    queryFn: getQueryFn({ on401: "throw" }),
    select: (json: any) => json?.data ?? json, // Unwrap API response envelope
    enabled: isSuperAdmin,
  });

  // Fetch invite tokens
  const { data: inviteTokens = [], isLoading: invitesLoading } = useQuery<InviteToken[]>({
    queryKey: ["/api/invites"],
    queryFn: getQueryFn({ on401: "throw" }),
    select: (json: any) => json?.data ?? json, // Unwrap API response envelope
    enabled: isSuperAdmin,
  });


  // Create invite form
  const form = useForm<CreateInviteFormData>({
    resolver: zodResolver(createInviteSchema),
    defaultValues: {
      organizationName: "",
      organizationSlug: "",
    },
  });

  // Create invite mutation
  const createInviteMutation = useMutation({
    mutationFn: async (data: CreateInviteFormData) => {
      return await apiRequest("POST", "/api/invites", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/invites"] });
      form.reset();
      toast({
        title: "Success",
        description: "Invite token created successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to create invite token",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: CreateInviteFormData) => {
    createInviteMutation.mutate(data);
  };

  // Generate public invite URL
  const generatePublicInviteUrl = (token: string) => {
    // Check if we're in development mode
    if (import.meta.env.DEV || window.location.hostname === 'localhost') {
      return `${window.location.origin}/invite/${token}`;
    }
    
    // For production, use Replit public domain
    // The current URL format for Replit apps is: https://replit-app-name--username.replit.app
    const currentDomain = window.location.hostname;
    if (currentDomain.includes('.replit.app')) {
      return `https://${currentDomain}/invite/${token}`;
    }
    
    // Fallback to current origin if we can't determine the pattern
    return `${window.location.origin}/invite/${token}`;
  };

  // Copy invite link to clipboard
  const copyInviteLink = async (token: string) => {
    const inviteUrl = generatePublicInviteUrl(token);
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast({
        title: "Copied",
        description: "Public invite link copied to clipboard",
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to copy invite link",
        variant: "destructive",
      });
    }
  };

  // Auto-generate slug from organization name
  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  };

  // Redirect if not super admin
  if (!isSuperAdmin) {
    return (
      <div className="container mx-auto p-6">
        <Alert variant="destructive">
          <Shield className="h-4 w-4" />
          <AlertDescription>
            Super admin access required to view this dashboard.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  return (
    <div className="container mx-auto p-6" data-testid="super-admin-dashboard">
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight" data-testid="text-page-title">
          Super Admin Dashboard
        </h1>
        <p className="text-muted-foreground">
          Manage organizations and invite links across the entire system
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="overview" data-testid="tab-overview">Overview</TabsTrigger>
          <TabsTrigger value="organizations" data-testid="tab-organizations">Organizations</TabsTrigger>
          <TabsTrigger value="invites" data-testid="tab-invites">Invite Management</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Organizations</p>
                    <p className="text-3xl font-bold text-foreground" data-testid="stat-total-organizations">
                      {(() => {
                        const value = statsLoading ? "-" : stats?.totalOrganizations || 0;
                        console.log("🎯 RENDER ORG VALUE:", value, "from stats:", stats?.totalOrganizations);
                        return value;
                      })()}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                    <Building className="text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Employees</p>
                    <p className="text-3xl font-bold text-foreground" data-testid="stat-total-employees">
                      {statsLoading ? "-" : stats?.totalEmployees || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                    <Users className="text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">On Leave Today</p>
                    <p className="text-3xl font-bold text-foreground" data-testid="stat-on-leave-today">
                      {statsLoading ? "-" : stats?.totalOnLeave || 0}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                    <Calendar className="text-amber-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Total Deductions</p>
                    <p className="text-3xl font-bold text-destructive" data-testid="stat-total-deductions">
                      {statsLoading ? "-" : formatCurrency(stats?.totalDeductions || 0)}
                    </p>
                  </div>
                  <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
                    <IndianRupee className="text-red-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Organizations */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Recent Organizations
              </CardTitle>
            </CardHeader>
            <CardContent>
              {orgsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-16 bg-muted rounded animate-pulse" />
                  ))}
                </div>
              ) : organizations.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No organizations found. Create invite links to allow users to create organizations.
                </p>
              ) : (
                <div className="space-y-4">
                  {organizations.slice(0, 5).map((org) => (
                    <div key={org.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div>
                        <h3 className="font-medium">{org.name}</h3>
                        <p className="text-sm text-muted-foreground">@{org.slug}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">
                          {org.employeeCount !== undefined ? `${org.employeeCount} employees` : 'Loading...'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Created {new Date(org.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Organizations Tab */}
        <TabsContent value="organizations" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>All Organizations</CardTitle>
            </CardHeader>
            <CardContent>
              {orgsLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="h-20 bg-muted rounded animate-pulse" />
                  ))}
                </div>
              ) : organizations.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No organizations found.
                </p>
              ) : (
                <div className="space-y-4">
                  {organizations.map((org) => (
                    <div key={org.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex items-center space-x-4">
                        <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                          <Building2 className="text-primary h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="font-medium">{org.name}</h3>
                          <p className="text-sm text-muted-foreground">@{org.slug}</p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-6">
                        <div className="text-center">
                          <p className="text-lg font-semibold">
                            {org.employeeCount !== undefined ? org.employeeCount : '–'}
                          </p>
                          <p className="text-xs text-muted-foreground">Employees</p>
                        </div>
                        <div className="text-center">
                          <p className="text-lg font-semibold">
                            {org.onLeaveToday !== undefined ? org.onLeaveToday : '–'}
                          </p>
                          <p className="text-xs text-muted-foreground">On Leave</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">
                            Created {new Date(org.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Invites Tab */}
        <TabsContent value="invites" className="space-y-6">
          {/* Create New Invite */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Plus className="h-5 w-5" />
                Create New Invite Link
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="organizationName"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Organization Name</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="e.g., Acme Corporation"
                              onChange={(e) => {
                                field.onChange(e);
                                // Auto-generate slug
                                const slug = generateSlug(e.target.value);
                                form.setValue("organizationSlug", slug);
                              }}
                              data-testid="input-organization-name"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="organizationSlug"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Organization Slug</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="e.g., acme-corporation"
                              data-testid="input-organization-slug"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={createInviteMutation.isPending}
                    data-testid="button-create-invite"
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    {createInviteMutation.isPending ? "Creating..." : "Create Invite Link"}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>

          {/* Existing Invites */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LinkIcon className="h-5 w-5" />
                Invite Links
              </CardTitle>
            </CardHeader>
            <CardContent>
              {invitesLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="h-24 bg-muted rounded animate-pulse" />
                  ))}
                </div>
              ) : inviteTokens.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No invite links created yet. Create your first invite above.
                </p>
              ) : (
                <div className="space-y-4">
                  {inviteTokens.map((invite) => (
                    <div key={invite.id} className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h3 className="font-medium">{invite.organizationName}</h3>
                          <Badge variant={invite.isUsed ? "secondary" : "default"}>
                            {invite.isUsed ? "Used" : "Active"}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">@{invite.organizationSlug}</p>
                        <p className="text-xs text-muted-foreground">
                          Created {new Date(invite.createdAt).toLocaleDateString()}
                          {invite.usedAt && ` • Used ${new Date(invite.usedAt).toLocaleDateString()}`}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {!invite.isUsed && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => copyInviteLink(invite.token)}
                            data-testid={`button-copy-invite-${invite.id}`}
                          >
                            <Copy className="h-4 w-4 mr-2" />
                            Copy Link
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}