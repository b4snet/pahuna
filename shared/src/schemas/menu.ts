import { z } from "zod";

export const menuCategoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(300).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
  active: z.boolean().optional(),
});

export type MenuCategoryCreateInput = z.infer<typeof menuCategoryCreateSchema>;

export const menuCategoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().max(300).nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type MenuCategoryUpdateInput = z.infer<typeof menuCategoryUpdateSchema>;

export const menuItemCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  categoryId: z.string().min(1),
  branchId: z.string().min(1).nullable().optional(),
  description: z.string().max(500).optional(),
  price: z.number().int().min(0),
  available: z.boolean().optional(),
  preparationMinutes: z.number().int().min(1).max(10_000).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export type MenuItemCreateInput = z.infer<typeof menuItemCreateSchema>;

export const menuItemUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    categoryId: z.string().min(1).optional(),
    branchId: z.string().min(1).nullable().optional(),
    description: z.string().max(500).nullable().optional(),
    price: z.number().int().min(0).optional(),
    available: z.boolean().optional(),
    preparationMinutes: z.number().int().min(1).max(10_000).nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export type MenuItemUpdateInput = z.infer<typeof menuItemUpdateSchema>;

export const menuListQuerySchema = z.object({
  search: z.string().max(120).optional(),
  categoryId: z.string().max(64).optional(),
  available: z.enum(["true", "false"]).optional(),
  branchId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type MenuListQuery = z.infer<typeof menuListQuerySchema>;
