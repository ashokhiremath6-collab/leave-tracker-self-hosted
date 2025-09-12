import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest } from "@/lib/queryClient";
import { 
  Building2, 
  Users, 
  Calendar, 
  CheckCircle, 
  XCircle, 
  AlertCircle, 
  Clock,
  ArrowRight,
  Shield
} from "lucide-react";

interface InviteInfo {
  organizationName: string;
  organizationSlug: string;
  createdAt: string;
  expiresAt?: string;
}

interface RedemptionResult {
  message: string;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  membership: {
    id: string;
    organizationId: string;
    userId: string;
    role: string;
  };
  employee: {
    id: string;
    name: string;
    email: string;
    organizationId: string;
  };
}

export default function Invite() {
  const { token } = useParams<{ token: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [redemptionComplete, setRedemptionComplete] = useState(false);

  // Fetch invite information
  const { 
    data: inviteInfo, 
    isLoading: inviteLoading, 
    error: inviteError 
  } = useQuery<InviteInfo>({
    queryKey: ["/api/invites", token, "info"],
    queryFn: async () => {
      const response = await fetch(`/api/invites/${token}/info`);
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch invite information");
      }
      return response.json();
    },
    enabled: !!token,
    retry: false,
  });

  // Redeem invite mutation
  const redeemMutation = useMutation({
    mutationFn: async (): Promise<RedemptionResult> => {
      const response = await apiRequest("POST", "/api/invites/redeem", { token });
      return await response.json();
    },
    onSuccess: (data) => {
      setRedemptionComplete(true);
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      
      toast({
        title: "Welcome aboard!",
        description: `You've successfully joined ${data.organization.name} as an organization administrator.`,
      });

      // Navigate to dashboard after short delay
      setTimeout(() => {
        setLocation("/");
      }, 3000);
    },
    onError: (error: Error) => {
      toast({
        title: "Redemption failed",
        description: error.message || "Failed to redeem invite. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleRedeem = () => {
    if (!isAuthenticated) {
      // Redirect to login first
      window.location.href = "/api/login";
      return;
    }
    redeemMutation.mutate();
  };

  const formatDate = (dateString: string) => {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateString));
  };

  const isExpired = !!(inviteInfo?.expiresAt && new Date() > new Date(inviteInfo.expiresAt));

  // Loading state
  if (authLoading || inviteLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100" data-testid="invite-loading">
        <Card className="w-full max-w-md">
          <CardContent className="pt-6">
            <div className="flex items-center justify-center space-x-2">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <span className="text-lg font-medium">Loading invitation...</span>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state (invalid token, expired, etc.)
  if (inviteError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-rose-100" data-testid="invite-error">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
              <XCircle className="h-6 w-6 text-red-600" />
            </div>
            <CardTitle className="text-xl font-bold text-red-900">Invalid Invitation</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription data-testid="text-error-message">
                {(inviteError as Error).message}
              </AlertDescription>
            </Alert>
            <p className="text-sm text-muted-foreground mb-4">
              This invitation link may be invalid, expired, or has already been used.
            </p>
            <Button 
              onClick={() => setLocation("/")}
              className="w-full"
              data-testid="button-go-home"
            >
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Success state after redemption
  if (redemptionComplete) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-emerald-100" data-testid="invite-success">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <CardTitle className="text-xl font-bold text-green-900">Welcome Aboard!</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <div className="space-y-4">
              <p className="text-green-800" data-testid="text-success-message">
                You've successfully joined <strong>{inviteInfo?.organizationName}</strong> as an organization administrator.
              </p>
              <div className="p-4 bg-green-50 rounded-lg">
                <div className="flex items-center justify-center space-x-2 text-green-700">
                  <Building2 className="h-5 w-5" />
                  <span className="font-medium" data-testid="text-organization-name">{inviteInfo?.organizationName}</span>
                </div>
                <Badge variant="outline" className="mt-2">Organization Administrator</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Redirecting to your dashboard in a few seconds...
              </p>
              <Button 
                onClick={() => setLocation("/")}
                className="w-full"
                data-testid="button-continue-dashboard"
              >
                <ArrowRight className="h-4 w-4 mr-2" />
                Continue to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Main invite details and redemption UI
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100" data-testid="invite-page">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mb-4">
            <Building2 className="h-6 w-6 text-blue-600" />
          </div>
          <CardTitle className="text-xl font-bold">Organization Invitation</CardTitle>
          <p className="text-muted-foreground">
            You've been invited to join an organization
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Organization details */}
          <div className="space-y-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <h3 className="font-semibold text-blue-900 mb-2" data-testid="text-organization-name">
                {inviteInfo?.organizationName}
              </h3>
              <div className="flex items-center space-x-2 text-blue-700 text-sm">
                <Users className="h-4 w-4" />
                <span>Organization Slug: {inviteInfo?.organizationSlug}</span>
              </div>
            </div>

            {/* Role information */}
            <div className="flex items-center justify-between p-3 bg-amber-50 rounded-lg">
              <div className="flex items-center space-x-2">
                <Shield className="h-4 w-4 text-amber-600" />
                <span className="text-amber-800 font-medium">Administrator Role</span>
              </div>
              <Badge variant="secondary">Admin</Badge>
            </div>

            {/* Invite metadata */}
            <div className="space-y-2 text-sm text-muted-foreground">
              <div className="flex items-center space-x-2">
                <Calendar className="h-4 w-4" />
                <span>Invited: {formatDate(inviteInfo?.createdAt || "")}</span>
              </div>
              {inviteInfo?.expiresAt && (
                <div className="flex items-center space-x-2">
                  <Clock className="h-4 w-4" />
                  <span className={isExpired ? "text-red-600" : ""}>
                    Expires: {formatDate(inviteInfo.expiresAt)}
                  </span>
                </div>
              )}
            </div>
          </div>

          <Separator />

          {/* Expiration warning */}
          {isExpired && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription data-testid="text-expired-warning">
                This invitation has expired and can no longer be used.
              </AlertDescription>
            </Alert>
          )}

          {/* Action buttons */}
          <div className="space-y-3">
            {!isAuthenticated ? (
              <div className="space-y-3">
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    You need to log in to accept this invitation.
                  </AlertDescription>
                </Alert>
                <Button 
                  onClick={handleRedeem}
                  className="w-full"
                  disabled={isExpired}
                  data-testid="button-login-accept"
                >
                  Login and Accept Invitation
                </Button>
              </div>
            ) : (
              <Button 
                onClick={handleRedeem}
                className="w-full"
                disabled={isExpired || redeemMutation.isPending}
                data-testid="button-accept-invitation"
              >
                {redeemMutation.isPending ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Accepting Invitation...
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Accept Invitation
                  </>
                )}
              </Button>
            )}
            
            <Button 
              variant="outline" 
              onClick={() => setLocation("/")}
              className="w-full"
              data-testid="button-decline"
            >
              Decline
            </Button>
          </div>

          {/* Additional info */}
          <div className="text-xs text-muted-foreground text-center">
            By accepting this invitation, you'll become an administrator of {inviteInfo?.organizationName} and can manage employees and leave records.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}