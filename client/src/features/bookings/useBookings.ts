import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Booking,
  BookingCreateInput,
  BookingStatusInput,
  BookingUpdateInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface BookingsResponse {
  data: Booking[];
}
interface BookingResponse {
  data: Booking;
}

export interface BookingFilters {
  search?: string;
  status?: string;
  type?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export function useBookings(filters: BookingFilters) {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.type) params.set("type", filters.type);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["bookings", filters],
    queryFn: () => api<BookingsResponse>(`/bookings${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: BookingCreateInput) =>
      api<BookingResponse>("/bookings", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useUpdateBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: BookingUpdateInput }) =>
      api<BookingResponse>(`/bookings/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["bookings", "detail", id] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useBookingStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: BookingStatusInput }) =>
      api<BookingResponse>(`/bookings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["bookings", "detail", id] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useDeleteBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/bookings/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["calendar"] });
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}
