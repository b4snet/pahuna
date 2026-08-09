import { z } from "zod";
import { bookingServiceInputSchema, bookingPackageInputSchema } from "./bookings.js";

export const EVENT_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
] as const;
export const EVENT_SOURCES = ["STAFF", "PHONE", "WALK_IN", "ONLINE"] as const;
export const VENUE_RESOURCE_TYPES = ["HALL", "SPACE"] as const;

// ------------------------------------------------------------------ event types

export const eventTypeCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().max(300).nullable().optional(),
  capacity: z.number().int().min(1).max(100_000).nullable().optional(),
  basePrice: z.number().int().min(0).nullable().optional(),
  color: z.string().trim().max(20).optional(),
  active: z.boolean().optional(),
});

export type EventTypeCreateInput = z.infer<typeof eventTypeCreateSchema>;

export const eventTypeUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().max(300).nullable().optional(),
    capacity: z.number().int().min(1).max(100_000).nullable().optional(),
    basePrice: z.number().int().min(0).nullable().optional(),
    color: z.string().trim().max(20).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type EventTypeUpdateInput = z.infer<typeof eventTypeUpdateSchema>;

// ------------------------------------------------------------------ events

export const eventCreateSchema = z
  .object({
    customerId: z.string().min(1).nullable().optional(),
    branchId: z.string().min(1),
    eventTypeId: z.string().min(1).nullable().optional(),
    hallIds: z.array(z.string().min(1)).min(1).max(10),
    assignedTo: z.string().min(1).nullable().optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    guests: z.number().int().min(1).max(100_000).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    internalNote: z.string().max(1000).nullable().optional(),
    source: z.enum(EVENT_SOURCES).optional(),
    depositAmount: z.number().int().min(0).nullable().optional(),
    services: z.array(bookingServiceInputSchema).max(100).default([]),
    packages: z.array(bookingPackageInputSchema).max(100).default([]),
  })
  .refine((data) => data.endAt > data.startAt, {
    message: "Event end time must be after its start time",
    path: ["endAt"],
  });

export type EventCreateInput = z.infer<typeof eventCreateSchema>;

export const eventStatusSchema = z.object({
  status: z.enum(EVENT_STATUSES),
  reason: z.string().max(500).nullable().optional(),
});

export type EventStatusInput = z.infer<typeof eventStatusSchema>;

export const eventListQuerySchema = z.object({
  status: z.enum(EVENT_STATUSES).optional(),
  eventTypeId: z.string().max(64).optional(),
  hallId: z.string().max(64).optional(),
  branchId: z.string().max(64).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type EventListQuery = z.infer<typeof eventListQuerySchema>;
