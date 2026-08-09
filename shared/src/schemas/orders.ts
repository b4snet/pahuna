import { z } from "zod";

export const ORDER_TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;
export const ORDER_STATUSES = ["OPEN", "PREPARING", "READY", "SERVED", "COMPLETED", "CANCELLED"] as const;
export const ORDER_ITEM_STATUSES = ["PENDING", "PREPARING", "READY", "SERVED", "CANCELLED"] as const;
export const ORDER_PAYMENT_STATUSES = ["UNPAID", "PARTIAL", "PAID", "REFUNDED"] as const;
export const PAYMENT_METHODS = ["CASH", "CARD", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;

export const orderItemInputSchema = z.object({
  menuItemId: z.string().min(1).nullable().optional(),
  name: z.string().trim().min(1).max(120),
  quantity: z.number().int().min(1).max(100_000).default(1),
  unitPrice: z.number().int().min(0),
  notes: z.string().max(300).nullable().optional(),
});

export type OrderItemInput = z.infer<typeof orderItemInputSchema>;

export const orderCreateSchema = z
  .object({
    type: z.enum(ORDER_TYPES).default("DINE_IN"),
    branchId: z.string().min(1),
    resourceId: z.string().min(1).nullable().optional(),
    customerId: z.string().min(1).nullable().optional(),
    discount: z.number().int().min(0).default(0),
    note: z.string().max(1000).nullable().optional(),
    items: z.array(orderItemInputSchema).min(1).max(200),
  })
  .refine((data) => data.discount >= 0, { message: "Discount cannot be negative", path: ["discount"] });

export type OrderCreateInput = z.infer<typeof orderCreateSchema>;

export const orderUpdateSchema = z
  .object({
    type: z.enum(ORDER_TYPES).optional(),
    resourceId: z.string().min(1).nullable().optional(),
    customerId: z.string().min(1).nullable().optional(),
    discount: z.number().int().min(0).optional(),
    note: z.string().max(1000).nullable().optional(),
    items: z.array(orderItemInputSchema).min(1).max(200).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type OrderUpdateInput = z.infer<typeof orderUpdateSchema>;

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
});

export type OrderStatusInput = z.infer<typeof orderStatusSchema>;

export const orderItemStatusSchema = z.object({
  status: z.enum(ORDER_ITEM_STATUSES),
});

export type OrderItemStatusInput = z.infer<typeof orderItemStatusSchema>;

export const orderPaymentSchema = z.object({
  amount: z.number().int().min(1),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().max(120).nullable().optional(),
  note: z.string().max(300).nullable().optional(),
});

export type OrderPaymentInput = z.infer<typeof orderPaymentSchema>;

export const orderListQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  type: z.enum(ORDER_TYPES).optional(),
  resourceId: z.string().max(64).optional(),
  customerId: z.string().max(64).optional(),
  branchId: z.string().max(64).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
