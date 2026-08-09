import { z } from "zod";
import { bookingServiceInputSchema, bookingPackageInputSchema } from "./bookings.js";

export const ROOM_TYPES = ["ROOM", "SUITE", "VILLA", "DORM", "OTHER"] as const;
export const STAY_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export const HOUSEKEEPING_TYPES = ["CLEANING", "DEEP_CLEAN", "TURNOVER", "MAINTENANCE"] as const;
export const HOUSEKEEPING_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export const HOUSEKEEPING_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;

// ------------------------------------------------------------------ room types

export const roomTypeCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().max(300).nullable().optional(),
  capacityAdults: z.number().int().min(1).max(1000).nullable().optional(),
  capacityChildren: z.number().int().min(0).max(1000).nullable().optional(),
  baseRate: z.number().int().min(0).nullable().optional(),
  amenities: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  active: z.boolean().optional(),
});

export type RoomTypeCreateInput = z.infer<typeof roomTypeCreateSchema>;

export const roomTypeUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().max(300).nullable().optional(),
    capacityAdults: z.number().int().min(1).max(1000).nullable().optional(),
    capacityChildren: z.number().int().min(0).max(1000).nullable().optional(),
    baseRate: z.number().int().min(0).nullable().optional(),
    amenities: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type RoomTypeUpdateInput = z.infer<typeof roomTypeUpdateSchema>;

// ------------------------------------------------------------------ stays

export const stayCreateSchema = z
  .object({
    customerId: z.string().min(1).nullable().optional(),
    branchId: z.string().min(1),
    roomId: z.string().min(1),
    assignedTo: z.string().min(1).nullable().optional(),
    checkIn: z.coerce.date(),
    checkOut: z.coerce.date(),
    guests: z.number().int().min(1).max(100_000).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    internalNote: z.string().max(1000).nullable().optional(),
    source: z.enum(["STAFF", "PHONE", "WALK_IN", "ONLINE"] as const).optional(),
    depositAmount: z.number().int().min(0).nullable().optional(),
    services: z.array(bookingServiceInputSchema).max(100).default([]),
    packages: z.array(bookingPackageInputSchema).max(100).default([]),
  })
  .refine((data) => data.checkOut > data.checkIn, {
    message: "Check-out must be after check-in",
    path: ["checkOut"],
  });

export type StayCreateInput = z.infer<typeof stayCreateSchema>;

export const stayStatusSchema = z.object({
  status: z.enum(STAY_STATUSES),
  reason: z.string().max(500).nullable().optional(),
});

export type StayStatusInput = z.infer<typeof stayStatusSchema>;

export const stayListQuerySchema = z.object({
  status: z.enum(STAY_STATUSES).optional(),
  customerId: z.string().max(64).optional(),
  roomId: z.string().max(64).optional(),
  branchId: z.string().max(64).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type StayListQuery = z.infer<typeof stayListQuerySchema>;

// ------------------------------------------------------------------ housekeeping

export const housekeepingTaskCreateSchema = z.object({
  resourceId: z.string().min(1),
  type: z.enum(HOUSEKEEPING_TYPES).default("CLEANING"),
  priority: z.enum(HOUSEKEEPING_PRIORITIES).default("MEDIUM"),
  assignedTo: z.string().min(1).nullable().optional(),
  scheduledAt: z.coerce.date().nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

export type HousekeepingTaskCreateInput = z.infer<typeof housekeepingTaskCreateSchema>;

export const housekeepingTaskUpdateSchema = z
  .object({
    type: z.enum(HOUSEKEEPING_TYPES).optional(),
    priority: z.enum(HOUSEKEEPING_PRIORITIES).optional(),
    assignedTo: z.string().min(1).nullable().optional(),
    scheduledAt: z.coerce.date().nullable().optional(),
    note: z.string().max(500).nullable().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type HousekeepingTaskUpdateInput = z.infer<typeof housekeepingTaskUpdateSchema>;

export const housekeepingTaskStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"] as const),
});

export type HousekeepingTaskStatusInput = z.infer<typeof housekeepingTaskStatusSchema>;

export const housekeepingListQuerySchema = z.object({
  status: z.enum(HOUSEKEEPING_STATUSES).optional(),
  type: z.enum(HOUSEKEEPING_TYPES).optional(),
  resourceId: z.string().max(64).optional(),
  assignedTo: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type HousekeepingListQuery = z.infer<typeof housekeepingListQuerySchema>;
