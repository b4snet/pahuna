import { z } from "zod";

export const REPORT_RANGES = ["7d", "30d", "90d", "12m"] as const;
export const REPORT_GROUP_BY = ["day", "week", "month"] as const;
export const REPORT_DATASETS = ["overview", "revenue", "bookings", "customers", "resources", "menu"] as const;

export const reportRangeSchema = z.object({
  range: z.enum(REPORT_RANGES).default("30d"),
  branchId: z.string().max(64).optional(),
  groupBy: z.enum(REPORT_GROUP_BY).optional(),
});

export type ReportRangeQuery = z.infer<typeof reportRangeSchema>;

export const reportExportSchema = z.object({
  dataset: z.enum(REPORT_DATASETS),
  range: z.enum(REPORT_RANGES).default("30d"),
  branchId: z.string().max(64).optional(),
});

export type ReportExportQuery = z.infer<typeof reportExportSchema>;
