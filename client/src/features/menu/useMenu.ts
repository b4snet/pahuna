import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  MenuCategory,
  MenuCategoryCreateInput,
  MenuCategoryUpdateInput,
  MenuItem,
  MenuItemCreateInput,
  MenuItemUpdateInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}

// ------------------------------------------------------------------ categories

export function useMenuCategories() {
  return useQuery({
    queryKey: ["menu", "categories"],
    queryFn: () => api<ListResponse<MenuCategory>>("/menu/categories").then((r) => r.data),
  });
}

export function useCreateMenuCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MenuCategoryCreateInput) =>
      api(`/menu/categories`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu", "categories"] }),
  });
}

export function useUpdateMenuCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: MenuCategoryUpdateInput }) =>
      api(`/menu/categories/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["menu", "items"] });
    },
  });
}

export function useDeleteMenuCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/menu/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu", "categories"] }),
  });
}

// ------------------------------------------------------------------ items

export interface MenuItemFilters {
  search?: string;
  categoryId?: string;
}

export function useMenuItems(filters: MenuItemFilters) {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.categoryId) params.set("categoryId", filters.categoryId);
  const qs = params.toString();

  return useQuery({
    queryKey: ["menu", "items", filters],
    queryFn: () => api<ListResponse<MenuItem>>(`/menu/items${qs ? `?${qs}` : ""}`).then((r) => r.data),
  });
}

export function useCreateMenuItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: MenuItemCreateInput) =>
      api(`/menu/items`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu", "items"] });
      queryClient.invalidateQueries({ queryKey: ["menu", "categories"] });
    },
  });
}

export function useUpdateMenuItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: MenuItemUpdateInput }) =>
      api(`/menu/items/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["menu", "items"] });
      queryClient.invalidateQueries({ queryKey: ["menu", "categories"] });
    },
  });
}

export function useDeleteMenuItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/menu/items/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["menu", "items"] }),
  });
}
