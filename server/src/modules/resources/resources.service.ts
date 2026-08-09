import type { Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

export async function listResources(
  auth: AuthContextInput,
  query: { search?: string; type?: string; branchId?: string; status?: string; limit?: number },
) {
  const search = query.search?.trim();
  const where: Prisma.ResourceWhereInput = { businessId: auth.businessId };
  if (search) {
    where.name = { contains: search, mode: "insensitive" };
  }
  if (query.type) {
    where.type = query.type as Prisma.ResourceWhereInput["type"];
  }
  if (query.branchId) {
    where.branchId = query.branchId;
  }
  if (query.status) {
    where.status = query.status as Prisma.ResourceWhereInput["status"];
  }

  return prisma.resource.findMany({
    where,
    include: { branch: { select: { id: true, name: true } } },
    orderBy: [{ type: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    take: Math.min(Math.max(query.limit ?? 100, 1), 200),
  });
}

export async function createResource(
  auth: AuthContextInput,
  input: {
    type: string;
    name: string;
    branchId: string;
    description?: string;
    capacity?: number;
    floor?: string;
    section?: string;
    amenities?: string[];
    baseRate?: number;
    sortOrder?: number;
    status?: string;
  },
  ip: string | null,
) {
  const branch = await prisma.branch.findFirst({
    where: { id: input.branchId, businessId: auth.businessId },
  });
  if (!branch) {
    throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
  }

  const resource = await prisma.resource.create({
    data: {
      businessId: auth.businessId,
      branchId: input.branchId,
      type: input.type as Prisma.ResourceCreateInput["type"],
      name: input.name,
      description: input.description,
      capacity: input.capacity,
      floor: input.floor,
      section: input.section,
      amenities: input.amenities ?? [],
      baseRate: input.baseRate,
      sortOrder: input.sortOrder,
      status: input.status as Prisma.ResourceCreateInput["status"],
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "resource.created",
    "resource",
    resource.id,
    input,
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "resource.created",
    title: "New resource added",
    body: `${resource.name} was added to your resources.`,
    data: { to: "/resources" },
  });

  return prisma.resource.findUniqueOrThrow({
    where: { id: resource.id },
    include: { branch: { select: { id: true, name: true } } },
  });
}

export async function updateResource(
  auth: AuthContextInput,
  resourceId: string,
  input: {
    type?: string;
    name?: string;
    branchId?: string;
    description?: string | null;
    capacity?: number | null;
    floor?: string | null;
    section?: string | null;
    amenities?: string[];
    baseRate?: number | null;
    sortOrder?: number;
    status?: string;
    active?: boolean;
  },
  ip: string | null,
) {
  const existing = await prisma.resource.findFirst({
    where: { id: resourceId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "Resource not found");
  }

  if (input.branchId) {
    const branch = await prisma.branch.findFirst({
      where: { id: input.branchId, businessId: auth.businessId },
    });
    if (!branch) {
      throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
    }
  }

  const data: Record<string, unknown> = {};
  if (input.type !== undefined) data.type = input.type;
  if (input.name !== undefined) data.name = input.name;
  if (input.branchId !== undefined) data.branchId = input.branchId;
  if (input.description !== undefined) data.description = input.description;
  if (input.capacity !== undefined) data.capacity = input.capacity;
  if (input.floor !== undefined) data.floor = input.floor;
  if (input.section !== undefined) data.section = input.section;
  if (input.amenities !== undefined) data.amenities = input.amenities;
  if (input.baseRate !== undefined) data.baseRate = input.baseRate;
  if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;
  if (input.status !== undefined) data.status = input.status;
  if (input.active !== undefined) data.active = input.active;

  const resource = await prisma.resource.update({ where: { id: resourceId }, data });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "resource.updated",
    "resource",
    resourceId,
    input,
  );

  const statusChanged = input.status !== undefined && input.status !== existing.status;
  const activeChanged = input.active !== undefined && input.active !== existing.active;
  if (statusChanged || activeChanged) {
    await notifyBusiness({
      businessId: auth.businessId,
      type: "resource.status_updated",
      title: "Resource status updated",
      body: `${existing.name} is now ${input.status ?? (input.active ? "active" : "inactive")}.`,
      data: { to: "/resources" },
    });
  }

  return prisma.resource.findUniqueOrThrow({
    where: { id: resourceId },
    include: { branch: { select: { id: true, name: true } } },
  });
}

export async function deleteResource(auth: AuthContextInput, resourceId: string, ip: string | null) {
  const existing = await prisma.resource.findFirst({
    where: { id: resourceId, businessId: auth.businessId },
    include: { _count: { select: { bookingResources: true, orders: true, housekeepingTasks: true } } },
  });
  if (!existing) {
    throw new HttpError(404, "RESOURCE_NOT_FOUND", "Resource not found");
  }

  const referenced =
    existing._count.bookingResources + existing._count.orders + existing._count.housekeepingTasks;
  if (referenced > 0) {
    throw new HttpError(409, "RESOURCE_IN_USE", "This resource is referenced by bookings, orders, or tasks and cannot be deleted");
  }

  await prisma.resource.delete({ where: { id: resourceId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "resource.deleted",
    "resource",
    resourceId,
    {},
  );
  return { ok: true };
}
