import { useQuery } from "@tanstack/react-query";
import type {
  BusinessDetails,
  ReportBookings,
  ReportCustomers,
  ReportMenu,
  ReportOverview,
  ReportResources,
  ReportRevenue,
} from "@pahuna/shared";
import { REPORT_DATASETS } from "@pahuna/shared";
import { api } from "../../lib/api";
import { useAuthStore } from "../../lib/auth-store";

interface ItemResponse<T> {
  data: T;
}

export interface ReportParams {
  range: string;
  branchId?: string;
  groupBy?: string;
}

function reportPath(endpoint: string, params: ReportParams): string {
  const q = new URLSearchParams({ range: params.range });
  if (params.groupBy) q.set("groupBy", params.groupBy);
  if (params.branchId) q.set("branchId", params.branchId);
  return `/reports/${endpoint}?${q.toString()}`;
}

function useReport<T>(endpoint: string, params: ReportParams) {
  return useQuery({
    queryKey: ["reports", endpoint, params],
    queryFn: () => api<ItemResponse<T>>(reportPath(endpoint, params)).then((r) => r.data),
  });
}

export function useReportOverview(params: ReportParams) {
  return useReport<ReportOverview>("overview", params);
}

export function useReportRevenue(params: ReportParams) {
  return useReport<ReportRevenue>("revenue", params);
}

export function useReportBookings(params: ReportParams) {
  return useReport<ReportBookings>("bookings", params);
}

export function useReportCustomers(params: ReportParams) {
  return useReport<ReportCustomers>("customers", params);
}

export function useReportResources(params: ReportParams) {
  return useReport<ReportResources>("resources", params);
}

export function useReportMenu(params: ReportParams) {
  return useReport<ReportMenu>("menu", params);
}

export function useBusinessDetails() {
  return useQuery({
    queryKey: ["business", "details"],
    queryFn: () => api<ItemResponse<BusinessDetails>>("/business").then((r) => r.data),
  });
}

/** Fetch a CSV export through the API and trigger a browser download. */
export async function exportReport(dataset: (typeof REPORT_DATASETS)[number], params: ReportParams): Promise<void> {
  const token = useAuthStore.getState().accessToken;
  const q = new URLSearchParams({ dataset, range: params.range });
  if (params.branchId) q.set("branchId", params.branchId);

  const res = await fetch(`/api/v1/reports/export?${q.toString()}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? "Could not export report");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `pahuna-${dataset}-${params.range}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
