import { z } from "zod";
import { BOOKING_TYPES } from "./bookings.js";

export const PORTAL_LINK_KINDS = ["PAYMENT", "TABLE"] as const;
export const PORTAL_LINK_STATUSES = ["ACTIVE", "USED", "EXPIRED", "CANCELLED"] as const;
export const PORTAL_LINK_AMOUNTS = ["DEPOSIT", "REMAINING", "TOTAL"] as const;

export const portalCustomerSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  phone: z.string().min(5).max(20).optional(),
  email: z.string().email().max(120).optional(),
});

export const portalBookingCreateSchema = z
  .object({
    branchId: z.string().min(1),
    resourceIds: z.array(z.string().min(1)).min(1).max(10),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    guests: z.number().int().min(1).max(100_000).nullable().optional(),
    note: z.string().max(1000).optional(),
    customer: portalCustomerSchema.optional(),
  })
  .refine((data) => data.endAt > data.startAt, {
    message: "End time must be after start time",
    path: ["endAt"],
  });

export type PortalBookingCreateInput = z.infer<typeof portalBookingCreateSchema>;

export const portalPaymentLinkResolveSchema = z.object({
  token: z.string().min(1).max(200),
});

export const portalPaymentPaySchema = z.object({
  method: z.enum(["CASH", "CARD", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"]),
  reference: z.string().max(120).optional(),
  name: z.string().min(1).max(120).optional(),
  phone: z.string().min(5).max(20).optional(),
});

export type PortalPaymentPayInput = z.infer<typeof portalPaymentPaySchema>;

export const portalTableOrderCreateSchema = z.object({
  customer: portalCustomerSchema.optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(100),
        notes: z.string().max(500).optional(),
      }),
    )
    .min(1)
    .max(50),
});

export type PortalTableOrderCreateInput = z.infer<typeof portalTableOrderCreateSchema>;

export const portalLinkCreatePaymentSchema = z.object({
  bookingId: z.string().min(1),
  amountType: z.enum(PORTAL_LINK_AMOUNTS).default("REMAINING"),
  label: z.string().max(120).optional(),
  expiresInDays: z.number().int().min(1).max(90).default(7),
});

export type PortalLinkCreatePaymentInput = z.infer<typeof portalLinkCreatePaymentSchema>;

export const portalLinkCreateTableSchema = z.object({
  resourceId: z.string().min(1),
  label: z.string().max(120).optional(),
  expiresInDays: z.number().int().min(1).max(365).default(30),
});

export type PortalLinkCreateTableInput = z.infer<typeof portalLinkCreateTableSchema>;

export const portalLinkListQuerySchema = z.object({
  kind: z.enum(PORTAL_LINK_KINDS).optional(),
  status: z.enum(PORTAL_LINK_STATUSES).optional(),
  bookingId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type PortalLinkListQuery = z.infer<typeof portalLinkListQuerySchema>;

export const portalSettingsSchema = z.object({
  publicEnabled: z.boolean().optional(),
  publicBookingEnabled: z.boolean().optional(),
  qrOrderingEnabled: z.boolean().optional(),
});

export type PortalSettingsInput = z.infer<typeof portalSettingsSchema>;

export const PORTAL_BOOKING_TYPES = BOOKING_TYPES;
