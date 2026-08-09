import { z } from "zod";

export const serviceCategoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(300).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export type ServiceCategoryCreateInput = z.infer<typeof serviceCategoryCreateSchema>;

export const serviceCategoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().max(300).nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type ServiceCategoryUpdateInput = z.infer<typeof serviceCategoryUpdateSchema>;

export const serviceCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  categoryId: z.string().min(1).nullable().optional(),
  description: z.string().max(500).optional(),
  price: z.number().int().min(0),
  durationMinutes: z.number().int().min(1).max(100_000).optional(),
  active: z.boolean().optional(),
});

export type ServiceCreateInput = z.infer<typeof serviceCreateSchema>;

export const serviceUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    categoryId: z.string().min(1).nullable().optional(),
    description: z.string().max(500).nullable().optional(),
    price: z.number().int().min(0).optional(),
    durationMinutes: z.number().int().min(1).max(100_000).nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type ServiceUpdateInput = z.infer<typeof serviceUpdateSchema>;

export const packageItemInputSchema = z.object({
  serviceId: z.string().min(1),
  included: z.boolean().optional(),
  quantity: z.number().int().min(1).max(100_000).optional(),
  price: z.number().int().min(0).optional(),
});

export type PackageItemInput = z.infer<typeof packageItemInputSchema>;

export const packageCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
  basePrice: z.number().int().min(0).optional(),
  terms: z.string().max(1000).optional(),
  capacity: z.number().int().min(1).max(100_000).optional(),
  active: z.boolean().optional(),
  items: z.array(packageItemInputSchema).max(100).optional(),
});

export type PackageCreateInput = z.infer<typeof packageCreateSchema>;

export const packageUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(500).nullable().optional(),
    basePrice: z.number().int().min(0).nullable().optional(),
    terms: z.string().max(1000).nullable().optional(),
    capacity: z.number().int().min(1).max(100_000).nullable().optional(),
    active: z.boolean().optional(),
    items: z.array(packageItemInputSchema).max(100).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type PackageUpdateInput = z.infer<typeof packageUpdateSchema>;
