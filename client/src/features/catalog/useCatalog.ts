import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Package,
  PackageCreateInput,
  PackageUpdateInput,
  Service,
  ServiceCategory,
  ServiceCategoryCreateInput,
  ServiceCategoryUpdateInput,
  ServiceCreateInput,
  ServiceUpdateInput,
} from "@pahuna/shared";
import { api } from "../../lib/api";

interface ListResponse<T> {
  data: T[];
}

// ------------------------------------------------------------------ categories

export function useServiceCategories() {
  return useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: () =>
      api<ListResponse<ServiceCategory>>("/catalog/categories").then((r) => r.data),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceCategoryCreateInput) =>
      api(`/catalog/categories`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] }),
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ServiceCategoryUpdateInput }) =>
      api(`/catalog/categories/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["catalog", "services"] });
    },
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/catalog/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] }),
  });
}

// ------------------------------------------------------------------ services

export function useServices() {
  return useQuery({
    queryKey: ["catalog", "services"],
    queryFn: () => api<ListResponse<Service>>("/catalog/services").then((r) => r.data),
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceCreateInput) =>
      api(`/catalog/services`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["catalog", "services"] });
      queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
  });
}

export function useUpdateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ServiceUpdateInput }) =>
      api(`/catalog/services/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["catalog", "services"] });
      queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/catalog/services/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["catalog", "services"] });
      queryClient.invalidateQueries({ queryKey: ["catalog", "categories"] });
      queryClient.invalidateQueries({ queryKey: ["catalog", "packages"] });
    },
  });
}

// ------------------------------------------------------------------ packages

export function usePackages() {
  return useQuery({
    queryKey: ["catalog", "packages"],
    queryFn: () => api<ListResponse<Package>>("/catalog/packages").then((r) => r.data),
  });
}

export function useCreatePackage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PackageCreateInput) =>
      api(`/catalog/packages`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["catalog", "packages"] }),
  });
}

export function useUpdatePackage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PackageUpdateInput }) =>
      api(`/catalog/packages/${id}`, { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["catalog", "packages"] }),
  });
}

export function useDeletePackage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/catalog/packages/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["catalog", "packages"] }),
  });
}
