import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../lib/queryClient";
import { useTenant } from "../contexts/TenantContext";
import type { SalaryPaymentSummary } from "@shared/salary-payments";

export function useSalaryPayment(employeeId: string, month: number, year: number) {
  const { tenantSlug } = useTenant();
  const client = useQueryClient();
  const key = ["salary-payments", tenantSlug] as const;
  const summary = useQuery<SalaryPaymentSummary>({
    queryKey: [...key, employeeId, month, year],
    queryFn: () => apiRequest(`/api/salary-payments/${encodeURIComponent(employeeId)}?month=${month}&year=${year}`),
    enabled: !!employeeId,
    staleTime: 0,
  });
  const save = useMutation({
    mutationFn: (input: { month: number; year: number; salaryPaid: string; paymentDate: string; notes?: string | null }) =>
      apiRequest(`/api/salary-payments/${encodeURIComponent(employeeId)}?month=${input.month}&year=${input.year}`, {
        method: "PUT",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["household-expenses", tenantSlug] }),
      ]);
    },
  });
  return { summary, save };
}
