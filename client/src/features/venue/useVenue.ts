import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  EventType,
  EventTypeCreateInput,
  EventTypeUpdateInput,
  VenueEvent,
  EventCreateInput,
  EventStatusInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}
interface ItemResponse<T> {
  data: T;
}

export interface VenueHall {
  id: string;
  name: string;
  type: string;
  status: string;
  capacity: number | null;
  baseRate: number | null;
  amenities: string[];
  branch: { id: string; name: string };
}

export interface EventFilters {
  status?: string;
  eventTypeId?: string;
  search?: string;
  limit?: number;
}

// ---------------------------------------------------------------- event types

export function useEventTypes() {
  return useQuery({
    queryKey: ["venue", "event-types"],
    queryFn: () => api<ListResponse<EventType>>("/venue/event-types").then((r) => r.data),
  });
}

export function useCreateEventType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EventTypeCreateInput) =>
      api<ItemResponse<EventType>>("/venue/event-types", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "event-types"] });
    },
  });
}

export function useUpdateEventType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EventTypeUpdateInput }) =>
      api<ItemResponse<EventType>>(`/venue/event-types/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "event-types"] });
    },
  });
}

export function useDeleteEventType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/venue/event-types/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "event-types"] });
    },
  });
}

// ---------------------------------------------------------------- halls

export function useHalls() {
  return useQuery({
    queryKey: ["venue", "halls"],
    queryFn: () => api<ListResponse<VenueHall>>("/venue/halls").then((r) => r.data),
  });
}

// ---------------------------------------------------------------- events

export function useEvents(filters: EventFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.eventTypeId) params.set("eventTypeId", filters.eventTypeId);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["venue", "events", filters],
    queryFn: () => api<ListResponse<VenueEvent>>(`/venue/events${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: EventCreateInput) =>
      api<ItemResponse<VenueEvent>>("/venue/events", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "events"] });
      queryClient.invalidateQueries({ queryKey: ["venue", "halls"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useEventStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EventStatusInput }) =>
      api<ItemResponse<VenueEvent>>(`/venue/events/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "events"] });
      queryClient.invalidateQueries({ queryKey: ["venue", "halls"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useDeleteEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/venue/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["venue", "events"] });
      queryClient.invalidateQueries({ queryKey: ["venue", "halls"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}
