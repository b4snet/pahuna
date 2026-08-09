import { z } from "zod";
import { RESOURCE_TYPES } from "./business.js";

export const RESOURCE_STATUSES = [
  "AVAILABLE",
  "RESERVED",
  "OCCUPIED",
  "CLEANING",
  "MAINTENANCE",
  "OUT_OF_SERVICE",
] as const;

export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export const resourceCreateSchema = z.object({
  type: z.enum(RESOURCE_TYPES),
  name: z.string().trim().min(1).max(120),
  branchId: z.string().min(1),
  description: z.string().max(500).optional(),
  capacity: z.number().int().min(1).max(10_000).optional(),
  floor: z.string().max(60).optional(),
  section: z.string().max(60).optional(),
  amenities: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  baseRate: z.number().int().min(0).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  status: z.enum(RESOURCE_STATUSES).optional(),
});

export type ResourceCreateInput = z.infer<typeof resourceCreateSchema>;

export const resourceUpdateSchema = z
  .object({
    type: z.enum(RESOURCE_TYPES).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    branchId: z.string().min(1).optional(),
    description: z.string().max(500).nullable().optional(),
    capacity: z.number().int().min(1).max(10_000).nullable().optional(),
    floor: z.string().max(60).nullable().optional(),
    section: z.string().max(60).nullable().optional(),
    amenities: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    baseRate: z.number().int().min(0).nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    status: z.enum(RESOURCE_STATUSES).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type ResourceUpdateInput = z.infer<typeof resourceUpdateSchema>;
