import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Customer,
  CustomerCreateInput,
  CustomerDetail,
  CustomerNoteCreateInput,
  CustomerUpdateInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface CustomersResponse {
  data: Customer[];
}
interface CustomerDetailResponse {
  data: CustomerDetail;
}

export function useCustomers(search: string) {
  const params = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
  return useQuery({
    queryKey: ["customers", search.trim()],
    queryFn: () => api<CustomersResponse>(`/customers${params}`).then((r) => r.data),
  });
}

export function useCustomerDetail(id: string | null) {
  return useQuery({
    queryKey: ["customers", "detail", id],
    queryFn: () => api<CustomerDetailResponse>(`/customers/${id}`).then((r) => r.data),
    enabled: Boolean(id),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerCreateInput) =>
      api<{ data: Customer }>("/customers", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CustomerUpdateInput }) =>
      api<{ data: Customer }>(`/customers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      queryClient.invalidateQueries({ queryKey: ["customers", "detail", id] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useAddCustomerNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: CustomerNoteCreateInput }) =>
      api(`/customers/${id}/notes`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: (_data, { id }) =>
      queryClient.invalidateQueries({ queryKey: ["customers", "detail", id] }),
  });
}
