import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  HousekeepingTask,
  HousekeepingTaskCreateInput,
  HousekeepingTaskStatusInput,
  HousekeepingTaskUpdateInput,
  RoomType,
  RoomTypeCreateInput,
  RoomTypeUpdateInput,
  Stay,
  StayCreateInput,
  StayStatusInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}
interface ItemResponse<T> {
  data: T;
}

export interface HotelRoom {
  id: string;
  name: string;
  status: string;
  capacity: number | null;
  floor: string | null;
  baseRate: number | null;
  branch: { id: string; name: string };
}

export interface StayFilters {
  status?: string;
  search?: string;
  limit?: number;
}

export function useRooms() {
  return useQuery({
    queryKey: ["hotel", "rooms"],
    queryFn: () => api<ListResponse<HotelRoom>>("/hotel/rooms").then((r) => r.data),
  });
}

// ---------------------------------------------------------------- room types

export function useRoomTypes() {
  return useQuery({
    queryKey: ["hotel", "room-types"],
    queryFn: () => api<ListResponse<RoomType>>("/hotel/room-types").then((r) => r.data),
  });
}

export function useCreateRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RoomTypeCreateInput) =>
      api<ItemResponse<RoomType>>("/hotel/room-types", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "room-types"] });
    },
  });
}

export function useUpdateRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RoomTypeUpdateInput }) =>
      api<ItemResponse<RoomType>>(`/hotel/room-types/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "room-types"] });
    },
  });
}

export function useDeleteRoomType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/hotel/room-types/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "room-types"] });
    },
  });
}

// ---------------------------------------------------------------- stays

export function useStays(filters: StayFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["hotel", "stays", filters],
    queryFn: () => api<ListResponse<Stay>>(`/hotel/stays${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateStay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StayCreateInput) =>
      api<ItemResponse<Stay>>("/hotel/stays", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "stays"] });
      queryClient.invalidateQueries({ queryKey: ["hotel", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useStayStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: StayStatusInput }) =>
      api<ItemResponse<Stay>>(`/hotel/stays/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: (_data) => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "stays"] });
      queryClient.invalidateQueries({ queryKey: ["hotel", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["hotel", "housekeeping"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useDeleteStay() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/hotel/stays/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "stays"] });
      queryClient.invalidateQueries({ queryKey: ["hotel", "rooms"] });
      queryClient.invalidateQueries({ queryKey: ["bookings"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

// ---------------------------------------------------------------- housekeeping

export interface HousekeepingFilters {
  status?: string;
  limit?: number;
}

export function useHousekeeping(filters: HousekeepingFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.limit) params.set("limit", String(filters.limit));
  const qs = params.toString();

  return useQuery({
    queryKey: ["hotel", "housekeeping", filters],
    queryFn: () => api<ListResponse<HousekeepingTask>>(`/hotel/housekeeping${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateHousekeepingTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: HousekeepingTaskCreateInput) =>
      api<ItemResponse<HousekeepingTask>>("/hotel/housekeeping", {
        method: "POST",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "housekeeping"] });
    },
  });
}

export function useUpdateHousekeepingTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: HousekeepingTaskUpdateInput }) =>
      api<ItemResponse<HousekeepingTask>>(`/hotel/housekeeping/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "housekeeping"] });
    },
  });
}

export function useHousekeepingStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: HousekeepingTaskStatusInput }) =>
      api<ItemResponse<HousekeepingTask>>(`/hotel/housekeeping/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel", "housekeeping"] });
      queryClient.invalidateQueries({ queryKey: ["hotel", "rooms"] });
    },
  });
}
