import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Building2, ChevronDown, Shield } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/contexts/OrganizationContext";

interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  employeeCount?: number;
}

export default function OrganizationSwitcher() {
  const { isSuperAdmin } = useAuth();
  const { currentOrganization, setCurrentOrganization } = useOrganization();

  // Fetch all organizations for super admin
  const { data: allOrganizations = [] } = useQuery<Organization[]>({
    queryKey: ["/api/super-admin/organizations"],
    enabled: isSuperAdmin,
  });

  const handleOrganizationSelect = (org: Organization | null) => {
    setCurrentOrganization(org);
  };

  // Don't show switcher for non-super admins
  if (!isSuperAdmin) {
    return null;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="w-64 justify-between" data-testid="button-organization-switcher">
          <div className="flex items-center space-x-2">
            {currentOrganization ? (
              <>
                <Building2 className="h-4 w-4" />
                <span className="truncate">{currentOrganization.name}</span>
              </>
            ) : (
              <>
                <Shield className="h-4 w-4" />
                <span>Super Admin View</span>
              </>
            )}
          </div>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64" align="start">
        {/* Super Admin Global View */}
        <DropdownMenuItem 
          onClick={() => handleOrganizationSelect(null)}
          className={!currentOrganization ? "bg-accent" : ""}
          data-testid="org-option-global"
        >
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center space-x-2">
              <Shield className="h-4 w-4" />
              <span>Super Admin View</span>
            </div>
            <Badge variant="secondary">Global</Badge>
          </div>
        </DropdownMenuItem>
        
        <DropdownMenuSeparator />
        
        {/* Organization List */}
        {allOrganizations.length > 0 ? (
          allOrganizations.map((org) => (
            <DropdownMenuItem
              key={org.id}
              onClick={() => handleOrganizationSelect(org)}
              className={currentOrganization?.id === org.id ? "bg-accent" : ""}
              data-testid={`org-option-${org.slug}`}
            >
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center space-x-2">
                  <Building2 className="h-4 w-4" />
                  <div>
                    <div className="font-medium">{org.name}</div>
                    <div className="text-xs text-muted-foreground">@{org.slug}</div>
                  </div>
                </div>
                {org.employeeCount !== undefined && (
                  <Badge variant="outline">{org.employeeCount} employees</Badge>
                )}
              </div>
            </DropdownMenuItem>
          ))
        ) : (
          <DropdownMenuItem disabled>
            <span className="text-muted-foreground">No organizations found</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}