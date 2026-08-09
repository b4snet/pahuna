import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Resource, ResourceCreateInput, ResourceUpdateInput } from "@pahuna/shared";
import { api } from "../../lib/api";

interface ResourcesResponse {
  data: Resource[];
}

export interface ResourceFilters {
  search?: string;
  type?: string;
  branchId?: string;
  status?: string;
}

export function useResources(filters: ResourceFilters) {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.type) params.set("type", filters.type);
  if (filters.branchId) params.set("branchId", filters.branchId);
  if (filters.status) params.set("status", filters.status);
  const qs = params.toString();

  return useQuery({
    queryKey: ["resources", filters],
    queryFn: () => api<ResourcesResponse>(`/resources${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ResourceCreateInput) =>
      api<{ data: Resource }>("/resources", { method: "POST", body: JSON.stringify(input) }).then(
        (r) => r.data,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useUpdateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ResourceUpdateInput }) =>
      api<{ data: Resource }>(`/resources/${id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }).then((r) => r.data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}

export function useDeleteResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/resources/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resources"] });
      queryClient.invalidateQueries({ queryKey: ["business", "stats"] });
    },
  });
}
