import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/TenantContext";
import type { ExpenseInput, ExpenditureReport, HouseholdCategory, HouseholdVendor } from "@shared/household-expenses";

// Tenant-specific keys also prevent cached finance data crossing organisations.
export function useHouseholdExpenses(month: number, year: number) {
  const { tenantSlug } = useTenant();
  const client = useQueryClient();
  const key = ["household-expenses", tenantSlug];
  const categories = useQuery<HouseholdCategory[]>({
    queryKey: [...key, "categories"],
    queryFn: () => apiRequest("/api/household-expenses/categories"),
  });
  const vendors = useQuery<HouseholdVendor[]>({
    queryKey: [...key, "vendors"],
    queryFn: () => apiRequest("/api/household-expenses/vendors"),
  });
  const report = useQuery<ExpenditureReport>({
    queryKey: [...key, "report", month, year],
    queryFn: () => apiRequest(`/api/household-expenses/report?month=${month}&year=${year}`),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: key });
  };
  const saveCategory = useMutation({
    mutationFn: (input: { id?: string; name?: string; parentId?: string | null; archived?: boolean }) => {
      const { id, ...body } = input;
      return apiRequest(`/api/household-expenses/categories${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST", body: JSON.stringify(body),
      });
    },
    onSuccess: refresh,
  });
  const saveVendor = useMutation({
    mutationFn: (input: { id?: string; name?: string; categoryIds?: string[]; archived?: boolean }) => {
      const { id, ...body } = input;
      return apiRequest(`/api/household-expenses/vendors${id ? `/${id}` : ""}`, {
        method: id ? "PUT" : "POST", body: JSON.stringify(body),
      });
    },
    onSuccess: refresh,
  });
  const deleteCategory = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/household-expenses/categories/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const saveExpense = useMutation({
    mutationFn: (input: { id?: string; values: ExpenseInput }) => apiRequest(`/api/household-expenses/entries${input.id ? `/${input.id}` : ""}`, {
      method: input.id ? "PUT" : "POST", body: JSON.stringify(input.values),
    }),
    onSuccess: refresh,
  });
  const deleteExpense = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/household-expenses/entries/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  return { categories, vendors, report, saveCategory, deleteCategory, saveVendor, saveExpense, deleteExpense };
}
