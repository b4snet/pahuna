import { z } from "zod";

export const BUSINESS_TYPES = [
  "RESTAURANT",
  "CAFE",
  "PARTY_PALACE",
  "BANQUET",
  "EVENT_VENUE",
  "HOTEL",
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const RESOURCE_TYPES = ["TABLE", "HALL", "ROOM", "SPACE", "OTHER"] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

export const emailSchema = z.email().trim().toLowerCase().max(200);

export const passwordSchema = z.string().min(8).max(200);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  businessName: z.string().trim().min(1).max(120),
  businessType: z.enum(BUSINESS_TYPES),
});

export type RegisterInput = z.infer<typeof registerSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: passwordSchema,
});

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const resourceInputSchema = z.object({
  type: z.enum(RESOURCE_TYPES),
  name: z.string().trim().min(1).max(120),
  capacity: z.number().int().min(1).max(10_000).optional(),
  baseRate: z.number().int().min(0).optional(),
  description: z.string().max(500).optional(),
});

export const onboardingSchema = z.object({
  business: z.object({
    name: z.string().trim().min(1).max(120),
    businessType: z.enum(BUSINESS_TYPES).optional(),
    phone: z.string().max(30).optional(),
    email: z.email().max(200).optional(),
    address: z.string().max(300).optional(),
    currency: z.string().length(3).toUpperCase().default("INR"),
    timezone: z.string().min(1).max(60).default("Asia/Kolkata"),
  }),
  branch: z.object({
    name: z.string().trim().min(1).max(120),
    address: z.string().max(300).optional(),
    phone: z.string().max(30).optional(),
  }),
  resources: z.array(resourceInputSchema).max(50).default([]),
  modules: z
    .object({
      restaurant: z.boolean().default(false),
      hotel: z.boolean().default(false),
      venue: z.boolean().default(true),
    })
    .default({ restaurant: false, hotel: false, venue: true }),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export const businessUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().max(30).nullable().optional(),
    email: z.email().max(200).nullable().optional(),
    address: z.string().max(300).nullable().optional(),
    website: z.string().max(200).nullable().optional(),
    currency: z.string().length(3).toUpperCase().optional(),
    timezone: z.string().min(1).max(60).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export const branchCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().max(300).optional(),
  phone: z.string().max(30).optional(),
});

export const branchUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    address: z.string().max(300).nullable().optional(),
    phone: z.string().max(30).nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one field is required",
  });

export const staffCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  roleId: z.string().min(1),
  branchId: z.string().min(1).optional(),
  phone: z.string().max(30).optional(),
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUpdateSchema = z.object({
  roleId: z.string().min(1).optional(),
  branchId: z.string().min(1).nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export const roleCreateSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().max(300).optional(),
  permissions: z.array(z.string().min(1)).max(200).optional(),
});

export const roleUpdateSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().max(300).nullable().optional(),
});

export const rolePermissionsSchema = z.object({
  permissionKeys: z.array(z.string().min(1)).max(200),
});
