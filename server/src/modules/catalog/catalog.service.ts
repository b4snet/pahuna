import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

// ------------------------------------------------------------------ categories

export async function listServiceCategories(auth: AuthContextInput) {
  const categories = await prisma.serviceCategory.findMany({
    where: { businessId: auth.businessId },
    include: { _count: { select: { services: true } } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return categories.map(({ _count, ...category }) => ({
    ...category,
    serviceCount: _count.services,
  }));
}

export async function createServiceCategory(
  auth: AuthContextInput,
  input: { name: string; description?: string; sortOrder?: number },
  ip: string | null,
) {
  const category = await prisma.serviceCategory.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      description: input.description,
      sortOrder: input.sortOrder,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.category_created",
    "service_category",
    category.id,
    input,
  );
  return category;
}

export async function updateServiceCategory(
  auth: AuthContextInput,
  categoryId: string,
  input: { name?: string; description?: string | null; sortOrder?: number },
  ip: string | null,
) {
  const existing = await prisma.serviceCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  const category = await prisma.serviceCategory.update({
    where: { id: categoryId },
    data: {
      name: input.name,
      description: input.description === null ? null : input.description,
      sortOrder: input.sortOrder,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.category_updated",
    "service_category",
    categoryId,
    input,
  );
  return category;
}

export async function deleteServiceCategory(auth: AuthContextInput, categoryId: string, ip: string | null) {
  const existing = await prisma.serviceCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
    include: { _count: { select: { services: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }
  if (existing._count.services > 0) {
    throw new HttpError(409, "CATEGORY_IN_USE", "Move or remove its services before deleting this category");
  }

  await prisma.serviceCategory.delete({ where: { id: categoryId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.category_deleted",
    "service_category",
    categoryId,
    {},
  );
  return { ok: true };
}

// ------------------------------------------------------------------ services

export async function listServices(
  auth: AuthContextInput,
  query: { search?: string; categoryId?: string; limit?: number },
) {
  const search = query.search?.trim();
  const where: Prisma.ServiceWhereInput = { businessId: auth.businessId };
  if (search) {
    where.name = { contains: search, mode: "insensitive" };
  }
  if (query.categoryId) {
    where.categoryId = query.categoryId;
  }

  return prisma.service.findMany({
    where,
    include: { category: { select: { id: true, name: true } } },
    orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
    take: Math.min(Math.max(query.limit ?? 200, 1), 200),
  });
}

export async function createService(
  auth: AuthContextInput,
  input: {
    name: string;
    categoryId?: string | null;
    description?: string;
    price: number;
    durationMinutes?: number;
    active?: boolean;
  },
  ip: string | null,
) {
  await assertCategory(auth, input.categoryId);
  const service = await prisma.service.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      categoryId: input.categoryId,
      description: input.description,
      price: input.price,
      durationMinutes: input.durationMinutes,
      active: input.active ?? true,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.service_created",
    "service",
    service.id,
    input,
  );
  return service;
}

export async function updateService(
  auth: AuthContextInput,
  serviceId: string,
  input: {
    name?: string;
    categoryId?: string | null;
    description?: string | null;
    price?: number;
    durationMinutes?: number | null;
    active?: boolean;
  },
  ip: string | null,
) {
  const existing = await prisma.service.findFirst({
    where: { id: serviceId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "SERVICE_NOT_FOUND", "Service not found");
  }

  const newCategoryId = input.categoryId === undefined ? existing.categoryId : input.categoryId;
  await assertCategory(auth, newCategoryId);

  const service = await prisma.service.update({
    where: { id: serviceId },
    data: {
      name: input.name,
      categoryId: input.categoryId === undefined ? undefined : input.categoryId,
      description: input.description === null ? null : input.description,
      price: input.price,
      durationMinutes: input.durationMinutes === null ? null : input.durationMinutes,
      active: input.active,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.service_updated",
    "service",
    serviceId,
    input,
  );
  return service;
}

export async function deleteService(auth: AuthContextInput, serviceId: string, ip: string | null) {
  const existing = await prisma.service.findFirst({
    where: { id: serviceId, businessId: auth.businessId },
    include: { _count: { select: { packageItems: true, bookingServices: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "SERVICE_NOT_FOUND", "Service not found");
  }
  if (existing._count.packageItems > 0 || existing._count.bookingServices > 0) {
    throw new HttpError(409, "SERVICE_IN_USE", "This service is used by packages or bookings and cannot be deleted");
  }

  await prisma.service.delete({ where: { id: serviceId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.service_deleted",
    "service",
    serviceId,
    {},
  );
  return { ok: true };
}

// ------------------------------------------------------------------ packages

export async function listPackages(auth: AuthContextInput) {
  const packages = await prisma.package.findMany({
    where: { businessId: auth.businessId },
    include: {
      items: {
        include: { service: { select: { id: true, name: true } } },
        orderBy: { id: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });
  return packages.map((pkg) => ({
    id: pkg.id,
    name: pkg.name,
    description: pkg.description,
    basePrice: pkg.basePrice,
    terms: pkg.terms,
    capacity: pkg.capacity,
    active: pkg.active,
    createdAt: pkg.createdAt.toISOString(),
    updatedAt: pkg.updatedAt.toISOString(),
    items: pkg.items.map((item) => ({
      serviceId: item.serviceId,
      serviceName: item.service.name,
      included: item.included,
      quantity: item.quantity,
      price: item.price,
    })),
  }));
}

async function assertPackageItems(auth: AuthContextInput, items: { serviceId: string }[]) {
  const ids = [...new Set(items.map((item) => item.serviceId))];
  const count = await prisma.service.count({
    where: { id: { in: ids }, businessId: auth.businessId },
  });
  if (count !== ids.length) {
    throw new HttpError(400, "INVALID_SERVICES", "One or more selected services do not exist in this business");
  }
}

export async function createPackage(
  auth: AuthContextInput,
  input: {
    name: string;
    description?: string;
    basePrice?: number;
    terms?: string;
    capacity?: number;
    active?: boolean;
    items?: { serviceId: string; included?: boolean; quantity?: number; price?: number }[];
  },
  ip: string | null,
) {
  const items = input.items ?? [];
  if (items.length > 0) {
    await assertPackageItems(auth, items);
  }

  const pkg = await prisma.$transaction(async (tx) => {
    return tx.package.create({
      data: {
        businessId: auth.businessId,
        name: input.name,
        description: input.description,
        basePrice: input.basePrice,
        terms: input.terms,
        capacity: input.capacity,
        active: input.active ?? true,
        items:
          items.length > 0
            ? {
                create: items.map((item) => ({
                  serviceId: item.serviceId,
                  included: item.included ?? true,
                  quantity: item.quantity,
                  price: item.price,
                })),
              }
            : undefined,
      },
    });
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.package_created",
    "package",
    pkg.id,
    input,
  );
  return pkg;
}

export async function updatePackage(
  auth: AuthContextInput,
  packageId: string,
  input: {
    name?: string;
    description?: string | null;
    basePrice?: number | null;
    terms?: string | null;
    capacity?: number | null;
    active?: boolean;
    items?: { serviceId: string; included?: boolean; quantity?: number; price?: number }[];
  },
  ip: string | null,
) {
  const existing = await prisma.package.findFirst({
    where: { id: packageId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "PACKAGE_NOT_FOUND", "Package not found");
  }

  if (input.items && input.items.length > 0) {
    await assertPackageItems(auth, input.items);
  }

  const pkg = await prisma.$transaction(async (tx) => {
    const updated = await tx.package.update({
      where: { id: packageId },
      data: {
        name: input.name,
        description: input.description === null ? null : input.description,
        basePrice: input.basePrice === null ? null : input.basePrice,
        terms: input.terms === null ? null : input.terms,
        capacity: input.capacity === null ? null : input.capacity,
        active: input.active,
      },
    });

    if (input.items !== undefined) {
      await tx.packageItem.deleteMany({ where: { packageId } });
      if (input.items.length > 0) {
        await tx.packageItem.createMany({
          data: input.items.map((item) => ({
            packageId,
            serviceId: item.serviceId,
            included: item.included ?? true,
            quantity: item.quantity,
            price: item.price,
          })),
        });
      }
    }

    return updated;
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.package_updated",
    "package",
    packageId,
    input,
  );
  return pkg;
}

export async function deletePackage(auth: AuthContextInput, packageId: string, ip: string | null) {
  const existing = await prisma.package.findFirst({
    where: { id: packageId, businessId: auth.businessId },
    include: { _count: { select: { bookings: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "PACKAGE_NOT_FOUND", "Package not found");
  }
  if (existing._count.bookings > 0) {
    throw new HttpError(409, "PACKAGE_IN_USE", "This package is used by bookings and cannot be deleted");
  }

  await prisma.package.delete({ where: { id: packageId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "catalog.package_deleted",
    "package",
    packageId,
    {},
  );
  return { ok: true };
}

// ------------------------------------------------------------------ helpers

async function assertCategory(auth: AuthContextInput, categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await prisma.serviceCategory.findFirst({
    where: { id: categoryId, businessId: auth.businessId },
  });
  if (!category) {
    throw new HttpError(400, "INVALID_CATEGORY", "The selected category does not exist in this business");
  }
}
