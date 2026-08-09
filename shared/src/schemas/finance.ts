import { z } from "zod";
import { PAYMENT_METHODS } from "./orders.js";

export const PAYMENT_RECORD_STATUSES = ["PENDING", "SUCCESS", "FAILED", "REFUNDED"] as const;
export const INVOICE_STATUSES = ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"] as const;
export const PAYMENT_KINDS = ["BOOKING", "ORDER"] as const;

export const paymentCreateSchema = z.object({
  bookingId: z.string().min(1),
  amount: z.number().int().min(1),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().max(120).nullable().optional(),
  note: z.string().max(300).nullable().optional(),
});

export type PaymentCreateInput = z.infer<typeof paymentCreateSchema>;

export const paymentRefundSchema = z.object({
  reason: z.string().max(300).nullable().optional(),
});

export type PaymentRefundInput = z.infer<typeof paymentRefundSchema>;

export const paymentListQuerySchema = z.object({
  kind: z.enum(PAYMENT_KINDS).optional(),
  bookingId: z.string().max(64).optional(),
  orderId: z.string().max(64).optional(),
  customerId: z.string().max(64).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  status: z.enum(PAYMENT_RECORD_STATUSES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type PaymentListQuery = z.infer<typeof paymentListQuerySchema>;

export const invoiceCreateSchema = z.object({
  bookingId: z.string().min(1),
  dueDays: z.number().int().min(1).max(365).default(15),
});

export type InvoiceCreateInput = z.infer<typeof invoiceCreateSchema>;

export const invoiceStatusSchema = z.object({
  status: z.enum(["ISSUED", "CANCELLED"]),
});

export type InvoiceStatusInput = z.infer<typeof invoiceStatusSchema>;

export const invoiceListQuerySchema = z.object({
  status: z.enum(INVOICE_STATUSES).optional(),
  bookingId: z.string().max(64).optional(),
  customerId: z.string().max(64).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type InvoiceListQuery = z.infer<typeof invoiceListQuerySchema>;
