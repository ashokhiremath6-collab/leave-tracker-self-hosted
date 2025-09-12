import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { 
  Home,
  Users,
  User,
  LogOut,
  Settings,
  BarChart,
  Menu
} from "lucide-react";
import OrganizationSwitcher from "@/components/OrganizationSwitcher";

export default function Navigation() {
  const { user, isAuthenticated, isAdmin, isSuperAdmin, isOrgAdmin } = useAuth();
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!isAuthenticated) {
    return null;
  }

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  return (
    <nav className="border-b bg-background" data-testid="navigation">
      <div className="container mx-auto px-6">
        <div className="flex items-center justify-between h-16">
          {/* Logo/Brand */}
          <div className="flex items-center space-x-8">
            <Link href="/" className="text-xl font-bold" data-testid="nav-brand">
              Leave Tracker
            </Link>
            
            {/* Organization Switcher for Super Admins */}
            {isSuperAdmin && <OrganizationSwitcher />}
            
            {/* Desktop Navigation Links */}
            <div className="hidden md:flex space-x-4">
              {isAdmin ? (
                <>
                  <Button
                    variant={location === "/" ? "default" : "ghost"}
                    size="sm"
                    asChild
                    data-testid="nav-dashboard"
                  >
                    <Link href="/">
                      <BarChart className="h-4 w-4 mr-2" />
                      Dashboard
                    </Link>
                  </Button>
                  <Button
                    variant={location.startsWith("/admin/employees") ? "default" : "ghost"}
                    size="sm"
                    asChild
                    data-testid="nav-employees"
                  >
                    <Link href="/admin/employees">
                      <Users className="h-4 w-4 mr-2" />
                      Employees
                    </Link>
                  </Button>
                </>
              ) : (
                <Button
                  variant={location === "/" ? "default" : "ghost"}
                  size="sm"
                  asChild
                  data-testid="nav-my-profile"
                >
                  <Link href="/">
                    <User className="h-4 w-4 mr-2" />
                    My Profile
                  </Link>
                </Button>
              )}
            </div>
            
            {/* Mobile Navigation Menu */}
            <div className="md:hidden">
              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setMobileMenuOpen(true)}
                    data-testid="mobile-menu-trigger"
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-64">
                  <SheetHeader>
                    <SheetTitle>Navigation</SheetTitle>
                  </SheetHeader>
                  <div className="mt-6 space-y-2">
                    {isAdmin ? (
                      <>
                        <Button
                          variant={location === "/" ? "default" : "ghost"}
                          className="w-full justify-start"
                          asChild
                          onClick={() => setMobileMenuOpen(false)}
                          data-testid="mobile-nav-dashboard"
                        >
                          <Link href="/">
                            <BarChart className="h-4 w-4 mr-2" />
                            Dashboard
                          </Link>
                        </Button>
                        <Button
                          variant={location.startsWith("/admin/employees") ? "default" : "ghost"}
                          className="w-full justify-start"
                          asChild
                          onClick={() => setMobileMenuOpen(false)}
                          data-testid="mobile-nav-employees"
                        >
                          <Link href="/admin/employees">
                            <Users className="h-4 w-4 mr-2" />
                            Employees
                          </Link>
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant={location === "/" ? "default" : "ghost"}
                        className="w-full justify-start"
                        asChild
                        onClick={() => setMobileMenuOpen(false)}
                        data-testid="mobile-nav-my-profile"
                      >
                        <Link href="/">
                          <User className="h-4 w-4 mr-2" />
                          My Profile
                        </Link>
                      </Button>
                    )}
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* User Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="relative h-8 w-8 rounded-full" data-testid="user-menu-trigger">
                <Avatar className="h-8 w-8">
                  <AvatarFallback>
                    {user?.firstName?.[0] || user?.email?.[0] || "U"}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end" forceMount>
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none" data-testid="user-menu-name">
                    {user?.firstName && user?.lastName 
                      ? `${user.firstName} ${user.lastName}`
                      : user?.email
                    }
                  </p>
                  <p className="text-xs leading-none text-muted-foreground" data-testid="user-menu-email">
                    {user?.email}
                  </p>
                  <p className="text-xs leading-none text-muted-foreground" data-testid="user-menu-role">
                    {isSuperAdmin ? "Super Administrator" : isOrgAdmin ? "Organization Admin" : isAdmin ? "Administrator" : "Employee"}
                  </p>
                  {isOrgAdmin && (
                    <p className="text-xs leading-none text-muted-foreground font-mono">
                      Organization Admin Access
                    </p>
                  )}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              
              {isAdmin && (
                <DropdownMenuItem asChild data-testid="nav-admin-profile">
                  <Link href="/admin/profile">
                    <User className="mr-2 h-4 w-4" />
                    <span>My Profile</span>
                  </Link>
                </DropdownMenuItem>
              )}
              
              <DropdownMenuItem asChild data-testid="nav-settings">
                <Link href="/settings">
                  <Settings className="mr-2 h-4 w-4" />
                  <span>Settings</span>
                </Link>
              </DropdownMenuItem>
              
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleLogout} data-testid="nav-logout">
                <LogOut className="mr-2 h-4 w-4" />
                <span>Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </nav>
  );
}