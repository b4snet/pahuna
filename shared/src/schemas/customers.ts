import { z } from "zod";
import { emailSchema } from "./business.js";

export const customerCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().max(30).optional(),
  email: emailSchema.optional(),
  address: z.string().max(300).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
});

export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;

export const customerUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().max(30).nullable().optional(),
    email: emailSchema.nullable().optional(),
    address: z.string().max(300).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;

export const customerNoteCreateSchema = z.object({
  note: z.string().trim().min(1).max(2000),
});

export type CustomerNoteCreateInput = z.infer<typeof customerNoteCreateSchema>;
