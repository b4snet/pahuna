import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Order,
  OrderCreateInput,
  OrderItemStatusInput,
  OrderPaymentInput,
  OrderStatusInput,
  OrderUpdateInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}

export interface OrderFilters {
  status?: string;
  type?: string;
  search?: string;
  limit?: number;
}

export function useOrders(filters: OrderFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.type) params.set("type", filters.type);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["orders", filters],
    queryFn: () => api<ListResponse<Order>>(`/orders${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

function invalidateOrderData(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["orders"] });
  queryClient.invalidateQueries({ queryKey: ["resources"] });
  queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: OrderCreateInput) =>
      api<{ data: Order }>("/orders", { method: "POST", body: JSON.stringify(input) }).then((r) => r.data),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}

export function useUpdateOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: OrderUpdateInput }) =>
      api<{ data: Order }>(`/orders/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((r) => r.data),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}

export function useSetOrderStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: OrderStatusInput }) =>
      api<{ data: Order }>(`/orders/${id}/status`, { method: "PATCH", body: JSON.stringify(input) }).then((r) => r.data),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}

export function useSetOrderItemStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, itemId, input }: { id: string; itemId: string; input: OrderItemStatusInput }) =>
      api<{ data: Order }>(`/orders/${id}/items/${itemId}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: OrderPaymentInput }) =>
      api<{ data: Order }>(`/orders/${id}/payments`, { method: "POST", body: JSON.stringify(input) }).then((r) => r.data),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}

export function useDeleteOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/orders/${id}`, { method: "DELETE" }),
    onSuccess: () => invalidateOrderData(queryClient),
  });
}
