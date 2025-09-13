import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Users, Calendar, AlertTriangle, IndianRupee } from "lucide-react";

interface DashboardStats {
  totalEmployees: number;
  onLeaveToday: number;
  excessLeaveCases: number;
  totalDeductions: number;
}

export default function DashboardStats() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className="animate-pulse">
                <div className="h-4 bg-muted rounded w-24 mb-2"></div>
                <div className="h-8 bg-muted rounded w-12"></div>
              </div>
            </CardContent>
          </Card>
        ))}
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
    <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Employees</p>
              <p className="text-3xl font-bold text-foreground" data-testid="stat-total-employees">
                {isLoading ? "..." : (stats?.totalEmployees !== undefined ? stats.totalEmployees : "N/A")}
              </p>
            </div>
            <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
              <Users className="text-primary" />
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
                {isLoading ? "..." : (stats?.onLeaveToday !== undefined ? stats.onLeaveToday : "N/A")}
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
              <p className="text-sm font-medium text-muted-foreground">Excess Leave Cases</p>
              <p className="text-3xl font-bold text-destructive" data-testid="stat-excess-leave-cases">
                {isLoading ? "..." : (stats?.excessLeaveCases !== undefined ? stats.excessLeaveCases : "N/A")}
              </p>
            </div>
            <div className="w-12 h-12 bg-destructive/10 rounded-lg flex items-center justify-center">
              <AlertTriangle className="text-destructive" />
            </div>
          </div>
        </CardContent>
      </Card>
      
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Total Deductions</p>
              <p className="text-3xl font-bold text-foreground" data-testid="stat-total-deductions">
                {isLoading ? "..." : (stats?.totalDeductions !== undefined ? formatCurrency(stats.totalDeductions) : "N/A")}
              </p>
            </div>
            <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
              <IndianRupee className="text-red-600" />
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
