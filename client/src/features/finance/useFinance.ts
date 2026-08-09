import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  FinanceSummary,
  Invoice,
  InvoiceCreateInput,
  InvoiceStatusInput,
  PaymentCreateInput,
  PaymentRecord,
  PaymentRefundInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}
interface ItemResponse<T> {
  data: T;
}

export interface PaymentFilters {
  kind?: string;
  method?: string;
  status?: string;
  search?: string;
  bookingId?: string;
  limit?: number;
}

export interface InvoiceFilters {
  status?: string;
  search?: string;
  bookingId?: string;
  limit?: number;
}

// ---------------------------------------------------------------- summary

export function useFinanceSummary() {
  return useQuery({
    queryKey: ["finance", "summary"],
    queryFn: () => api<ItemResponse<FinanceSummary>>("/finance/summary").then((r) => r.data),
  });
}

// ---------------------------------------------------------------- payments

export function usePayments(filters: PaymentFilters) {
  const params = new URLSearchParams();
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.method) params.set("method", filters.method);
  if (filters.status) params.set("status", filters.status);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.bookingId) params.set("bookingId", filters.bookingId);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["finance", "payments", filters],
    queryFn: () => api<ListResponse<PaymentRecord>>(`/finance/payments${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useRecordPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentCreateInput) =>
      api<ItemResponse<PaymentRecord>>("/finance/payments", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useRefundPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PaymentRefundInput }) =>
      api<ItemResponse<PaymentRecord>>(`/finance/payments/${id}/refund`, {
        method: "POST",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["finance"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

// ---------------------------------------------------------------- invoices

export function useInvoices(filters: InvoiceFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.bookingId) params.set("bookingId", filters.bookingId);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["finance", "invoices", filters],
    queryFn: () => api<ListResponse<Invoice>>(`/finance/invoices${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: InvoiceCreateInput) =>
      api<ItemResponse<Invoice>>("/finance/invoices", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["finance", "invoices"] });
    },
  });
}

export function useInvoiceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: InvoiceStatusInput }) =>
      api<ItemResponse<Invoice>>(`/finance/invoices/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["finance", "invoices"] });
    },
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/finance/invoices/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["finance", "invoices"] });
    },
  });
}
