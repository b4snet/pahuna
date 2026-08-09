import { z } from "zod";

export const BOOKING_TYPES = ["EVENT", "RESERVATION", "STAY", "DINING"] as const;
export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "CHECKED_IN",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
  "REJECTED",
] as const;
export const BOOKING_SOURCES = ["STAFF", "PHONE", "WALK_IN", "ONLINE"] as const;
export const BOOKING_PAYMENT_STATUSES = ["UNPAID", "PARTIAL", "PAID", "REFUNDED"] as const;

export const bookingResourceInputSchema = z.object({
  resourceId: z.string().min(1),
  startAt: z.coerce.date().optional(),
  endAt: z.coerce.date().optional(),
  price: z.number().int().min(0).nullable().optional(),
});

export type BookingResourceInput = z.infer<typeof bookingResourceInputSchema>;

export const bookingServiceInputSchema = z.object({
  serviceId: z.string().min(1),
  quantity: z.number().int().min(1).max(100_000).default(1),
  unitPrice: z.number().int().min(0),
});

export type BookingServiceInput = z.infer<typeof bookingServiceInputSchema>;

export const bookingPackageInputSchema = z.object({
  packageId: z.string().min(1),
  quantity: z.number().int().min(1).max(100_000).default(1),
  price: z.number().int().min(0),
});

export type BookingPackageInput = z.infer<typeof bookingPackageInputSchema>;

export const bookingCreateSchema = z
  .object({
    type: z.enum(BOOKING_TYPES),
    customerId: z.string().min(1).nullable().optional(),
    branchId: z.string().min(1),
    assignedTo: z.string().min(1).nullable().optional(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    guests: z.number().int().min(1).max(100_000).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    internalNote: z.string().max(1000).nullable().optional(),
    source: z.enum(BOOKING_SOURCES).optional(),
    totalAmount: z.number().int().min(0).nullable().optional(),
    depositAmount: z.number().int().min(0).nullable().optional(),
    resources: z.array(bookingResourceInputSchema).max(100).default([]),
    services: z.array(bookingServiceInputSchema).max(100).default([]),
    packages: z.array(bookingPackageInputSchema).max(100).default([]),
  })
  .refine((data) => data.endAt > data.startAt, {
    message: "End time must be after start time",
    path: ["endAt"],
  });

export type BookingCreateInput = z.infer<typeof bookingCreateSchema>;

export const bookingUpdateSchema = z
  .object({
    type: z.enum(BOOKING_TYPES).optional(),
    customerId: z.string().min(1).nullable().optional(),
    branchId: z.string().min(1).optional(),
    assignedTo: z.string().min(1).nullable().optional(),
    startAt: z.coerce.date().optional(),
    endAt: z.coerce.date().optional(),
    guests: z.number().int().min(1).max(100_000).nullable().optional(),
    note: z.string().max(1000).nullable().optional(),
    internalNote: z.string().max(1000).nullable().optional(),
    source: z.enum(BOOKING_SOURCES).optional(),
    totalAmount: z.number().int().min(0).nullable().optional(),
    depositAmount: z.number().int().min(0).nullable().optional(),
    resources: z.array(bookingResourceInputSchema).max(100).optional(),
    services: z.array(bookingServiceInputSchema).max(100).optional(),
    packages: z.array(bookingPackageInputSchema).max(100).optional(),
  })
  .refine(
    (data) =>
      data.startAt === undefined || data.endAt === undefined || data.endAt > data.startAt,
    { message: "End time must be after start time", path: ["endAt"] },
  )
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type BookingUpdateInput = z.infer<typeof bookingUpdateSchema>;

export const bookingStatusSchema = z.object({
  status: z.enum(BOOKING_STATUSES),
  reason: z.string().max(500).nullable().optional(),
});

export type BookingStatusInput = z.infer<typeof bookingStatusSchema>;

export const bookingListQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  type: z.enum(BOOKING_TYPES).optional(),
  customerId: z.string().max(64).optional(),
  branchId: z.string().max(64).optional(),
  resourceId: z.string().max(64).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;
