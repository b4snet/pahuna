import type { Booking, BookingStatus, OrderStatus, Prisma, ResourceStatus } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

const ACTIVE_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN"];
const BLOCKING_BOOKING_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"];
const OPEN_STATUSES: OrderStatus[] = ["OPEN", "PREPARING", "READY", "SERVED"];

interface BookingResourceSlot {
  resourceId: string;
  startAt: Date;
  endAt: Date;
  price?: number | null;
}

export interface ConflictDetail {
  resourceId: string;
  resourceName: string;
  bookingNumber?: string;
  kind: "booking" | "blocked";
  startAt: Date;
  endAt: Date;
}

// ------------------------------------------------------------------ helpers

async function nextBookingNumber(businessId: string): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `BK-${year}-`;
  const last = await prisma.booking.findFirst({
    where: { businessId, bookingNumber: { startsWith: prefix } },
    orderBy: { bookingNumber: "desc" },
    select: { bookingNumber: true },
  });
  const lastSeq = last ? Number(last.bookingNumber.slice(prefix.length)) : 0;
  return `${prefix}${String(lastSeq + 1).padStart(6, "0")}`;
}

async function findConflicts(
  businessId: string,
  slots: BookingResourceSlot[],
  excludeBookingId?: string,
): Promise<ConflictDetail[]> {
  const conflicts: ConflictDetail[] = [];

  for (const slot of slots) {
    const overlapping = await prisma.bookingResource.findMany({
      where: {
        resourceId: slot.resourceId,
        status: "CONFIRMED",
        startAt: { lt: slot.endAt },
        endAt: { gt: slot.startAt },
        booking: {
          businessId,
          status: { in: BLOCKING_BOOKING_STATUSES },
          ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        },
      },
      include: {
        booking: { select: { bookingNumber: true } },
        resource: { select: { name: true } },
      },
    });

    for (const item of overlapping) {
      conflicts.push({
        resourceId: slot.resourceId,
        resourceName: item.resource.name,
        bookingNumber: item.booking.bookingNumber,
        kind: "booking",
        startAt: item.startAt,
        endAt: item.endAt,
      });
    }

    const blocked = await prisma.blockedPeriod.findMany({
      where: {
        businessId,
        resourceId: slot.resourceId,
        startAt: { lt: slot.endAt },
        endAt: { gt: slot.startAt },
      },
      include: { resource: { select: { name: true } } },
    });

    for (const item of blocked) {
      conflicts.push({
        resourceId: slot.resourceId,
        resourceName: item.resource?.name ?? "Resource",
        kind: "blocked",
        startAt: item.startAt,
        endAt: item.endAt,
      });
    }
  }

  return conflicts;
}

async function assertResources(auth: AuthContextInput, slots: BookingResourceSlot[]) {
  const ids = [...new Set(slots.map((slot) => slot.resourceId))];
  if (ids.length === 0) return;

  const count = await prisma.resource.count({
    where: { id: { in: ids }, businessId: auth.businessId, active: true },
  });
  if (count !== ids.length) {
    throw new HttpError(400, "INVALID_RESOURCES", "One or more selected resources do not exist or are inactive");
  }

  for (const slot of slots) {
    if (slot.endAt <= slot.startAt) {
      throw new HttpError(400, "INVALID_RESOURCE_TIME", "Resource end time must be after its start time");
    }
  }
}

/**
 * Recompute a resource's status from its active bookings and orders:
 * upgrade AVAILABLE when reserved/occupied, downgrade back when released.
 * Never overrides maintenance/cleaning/out-of-service.
 */
async function reconcileResourceStatus(resourceId: string) {
  const active = await prisma.bookingResource.findFirst({
    where: {
      resourceId,
      status: "CONFIRMED",
      booking: { status: { in: ACTIVE_STATUSES } },
    },
    select: { booking: { select: { status: true } } },
    orderBy: { booking: { startAt: "asc" } },
  });
  const activeOrder = await prisma.order.findFirst({
    where: { resourceId, status: { in: OPEN_STATUSES } },
    select: { id: true },
  });

  const resource = await prisma.resource.findUnique({ where: { id: resourceId } });
  if (!resource) return;
  if (["CLEANING", "MAINTENANCE", "OUT_OF_SERVICE"].includes(resource.status)) return;

  const next: ResourceStatus = activeOrder
    ? "OCCUPIED"
    : active
      ? active.booking.status === "CHECKED_IN"
        ? "OCCUPIED"
        : "RESERVED"
      : "AVAILABLE";

  if (next !== resource.status) {
    await prisma.resource.update({ where: { id: resourceId }, data: { status: next } });
  }
}

async function reconcileResourceStatuses(resourceIds: string[]) {
  for (const id of new Set(resourceIds)) {
    await reconcileResourceStatus(id);
  }
}

function bookingNumberSuffixError(code: string) {
  return code === "P2002";
}

export function bookingInclude() {
  return {
    customer: { select: { id: true, name: true, phone: true } },
    branch: { select: { id: true, name: true } },
    createdByUser: { select: { id: true, name: true } },
    assignedToUser: { select: { id: true, name: true } },
    resources: {
      include: { resource: { select: { id: true, name: true, type: true } } },
      orderBy: { startAt: "asc" },
    },
    services: {
      include: { service: { select: { id: true, name: true } } },
      orderBy: { id: "asc" },
    },
    packages: {
      include: { package: { select: { id: true, name: true } } },
      orderBy: { id: "asc" },
    },
  } satisfies Prisma.BookingInclude;
}

export function serializeBooking(booking: Prisma.BookingGetPayload<{ include: ReturnType<typeof bookingInclude> }>) {
  return {
    id: booking.id,
    bookingNumber: booking.bookingNumber,
    type: booking.type,
    status: booking.status,
    source: booking.source,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    guests: booking.guests,
    note: booking.note,
    totalAmount: booking.totalAmount,
    depositAmount: booking.depositAmount,
    remainingAmount: booking.remainingAmount,
    paymentStatus: booking.paymentStatus,
    cancellationReason: booking.cancellationReason,
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    createdAt: booking.createdAt.toISOString(),
    customer: booking.customer,
    branch: booking.branch,
    createdBy: booking.createdByUser,
    assignedTo: booking.assignedToUser,
    resources: booking.resources.map((item) => ({
      id: item.id,
      resourceId: item.resourceId,
      resourceName: item.resource.name,
      resourceType: item.resource.type,
      startAt: item.startAt.toISOString(),
      endAt: item.endAt.toISOString(),
      price: item.price,
      status: item.status,
    })),
    services: booking.services.map((item) => ({
      id: item.id,
      serviceId: item.serviceId,
      serviceName: item.service.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      status: item.status,
    })),
    packages: booking.packages.map((item) => ({
      id: item.id,
      packageId: item.packageId,
      packageName: item.package.name,
      quantity: item.quantity,
      price: item.price,
      status: item.status,
    })),
  };
}

// ------------------------------------------------------------------ queries

export async function listBookings(
  auth: AuthContextInput,
  query: {
    status?: string;
    type?: string;
    customerId?: string;
    branchId?: string;
    resourceId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    limit?: number;
  },
) {
  const where: Prisma.BookingWhereInput = { businessId: auth.businessId };

  if (query.status) where.status = query.status as BookingStatus;
  if (query.type) where.type = query.type as Booking["type"];
  if (query.customerId) where.customerId = query.customerId;
  if (query.branchId) where.branchId = query.branchId;
  if (query.resourceId) where.resources = { some: { resourceId: query.resourceId } };

  if (query.from || query.to) {
    where.startAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }

  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { bookingNumber: { contains: search, mode: "insensitive" } },
      { customer: { name: { contains: search, mode: "insensitive" } } },
      { customer: { phone: { contains: search, mode: "insensitive" } } },
    ];
  }

  const bookings = await prisma.booking.findMany({
    where,
    include: bookingInclude(),
    orderBy: [{ startAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });

  return bookings.map(serializeBooking);
}

export async function getBooking(auth: AuthContextInput, bookingId: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, businessId: auth.businessId },
    include: bookingInclude(),
  });
  if (!booking) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }
  return serializeBooking(booking);
}

// ------------------------------------------------------------------ create

function computeTotals(input: {
  resources?: { price?: number | null }[];
  services?: { quantity?: number; unitPrice?: number }[];
  packages?: { quantity?: number; price?: number }[];
}) {
  const resourceTotal = (input.resources ?? []).reduce((sum, item) => sum + (item.price ?? 0), 0);
  const serviceTotal = (input.services ?? []).reduce((sum, item) => sum + (item.quantity ?? 1) * (item.unitPrice ?? 0), 0);
  const packageTotal = (input.packages ?? []).reduce((sum, item) => sum + (item.quantity ?? 1) * (item.price ?? 0), 0);
  return resourceTotal + serviceTotal + packageTotal;
}

async function assertRefs(
  auth: AuthContextInput,
  input: { branchId: string; customerId?: string | null; assignedTo?: string | null },
) {
  const branch = await prisma.branch.findFirst({
    where: { id: input.branchId, businessId: auth.businessId },
    select: { id: true },
  });
  if (!branch) {
    throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
  }

  if (input.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: input.customerId, businessId: auth.businessId },
      select: { id: true },
    });
    if (!customer) {
      throw new HttpError(400, "INVALID_CUSTOMER", "The selected customer does not exist in this business");
    }
  }

  if (input.assignedTo) {
    const staff = await prisma.staff.findFirst({
      where: { userId: input.assignedTo, businessId: auth.businessId },
      select: { id: true },
    });
    if (!staff) {
      throw new HttpError(400, "INVALID_STAFF", "The assigned staff member does not belong to this business");
    }
  }
}

export async function createBooking(
  auth: AuthContextInput,
  input: {
    type: string;
    customerId?: string | null;
    branchId: string;
    eventTypeId?: string | null;
    assignedTo?: string | null;
    startAt: Date;
    endAt: Date;
    guests?: number | null;
    note?: string | null;
    internalNote?: string | null;
    source?: string;
    totalAmount?: number | null;
    depositAmount?: number | null;
    resources?: BookingResourceSlot[];
    services?: { serviceId: string; quantity?: number; unitPrice?: number }[];
    packages?: { packageId: string; quantity?: number; price?: number }[];
  },
  ip: string | null,
) {
  await assertRefs(auth, input);

  if (input.eventTypeId) {
    const eventType = await prisma.eventType.findFirst({
      where: { id: input.eventTypeId, businessId: auth.businessId },
      select: { id: true },
    });
    if (!eventType) {
      throw new HttpError(400, "INVALID_EVENT_TYPE", "The selected event type does not exist in this business");
    }
  }

  const resources = (input.resources ?? []).map((slot) => ({
    resourceId: slot.resourceId,
    startAt: slot.startAt ?? input.startAt,
    endAt: slot.endAt ?? input.endAt,
    price: slot.price,
  }));
  await assertResources(auth, resources);

  const conflicts = await findConflicts(auth.businessId, resources);
  if (conflicts.length > 0) {
    throw new HttpError(409, "RESOURCE_CONFLICT", "One or more resources are already booked", {
      conflicts: conflicts.map((c) => ({
        resourceId: c.resourceId,
        resourceName: c.resourceName,
        bookingNumber: c.bookingNumber ?? null,
        kind: c.kind,
        startAt: c.startAt.toISOString(),
        endAt: c.endAt.toISOString(),
      })),
    });
  }

  const services = input.services ?? [];
  const packages = input.packages ?? [];
  await assertServicesPackages(auth, services, packages);

  const totalAmount = input.totalAmount ?? computeTotals({ resources, services, packages });
  const depositAmount = input.depositAmount ?? 0;
  const remainingAmount = Math.max(totalAmount - depositAmount, 0);

  const data: Prisma.BookingCreateInput = {
    business: { connect: { id: auth.businessId } },
    branch: { connect: { id: input.branchId } },
    bookingNumber: await nextBookingNumber(auth.businessId),
    type: input.type as Booking["type"],
    customer: input.customerId ? { connect: { id: input.customerId } } : undefined,
    eventType: input.eventTypeId ? { connect: { id: input.eventTypeId } } : undefined,
    createdByUser: { connect: { id: auth.userId } },
    assignedToUser: input.assignedTo ? { connect: { id: input.assignedTo } } : undefined,
    startAt: input.startAt,
    endAt: input.endAt,
    guests: input.guests,
    note: input.note,
    internalNote: input.internalNote,
    source: input.source as Booking["source"],
    totalAmount,
    depositAmount,
    remainingAmount,
    resources:
      resources.length > 0
        ? { create: resources.map((slot) => ({ resourceId: slot.resourceId, startAt: slot.startAt, endAt: slot.endAt, price: slot.price })) }
        : undefined,
    services:
      services.length > 0
        ? {
            create: services.map((item) => ({
              serviceId: item.serviceId,
              quantity: item.quantity ?? 1,
              unitPrice: item.unitPrice ?? 0,
            })),
          }
        : undefined,
    packages:
      packages.length > 0
        ? {
            create: packages.map((item) => ({
              packageId: item.packageId,
              quantity: item.quantity ?? 1,
              price: item.price ?? 0,
            })),
          }
        : undefined,
  };

  let booking: Prisma.BookingGetPayload<{ include: ReturnType<typeof bookingInclude> }>;
  try {
    booking = await prisma.booking.create({
      data,
      include: bookingInclude(),
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && bookingNumberSuffixError(String((error as { code: string }).code))) {
      data.bookingNumber = await nextBookingNumber(auth.businessId);
      booking = await prisma.booking.create({ data, include: bookingInclude() });
    } else {
      throw error;
    }
  }

  await reconcileResourceStatuses(resources.map((slot) => slot.resourceId));

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "bookings.booking_created",
    "booking",
    booking.id,
    { bookingNumber: booking.bookingNumber, type: booking.type, startAt: booking.startAt, endAt: booking.endAt },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "booking.created",
    title: `New booking ${booking.bookingNumber}`,
    body: `${booking.type} · ${booking.customer?.name ?? "Walk-in"}`,
    data: { to: "/bookings", bookingId: booking.id },
  });

  return serializeBooking(booking);
}

async function assertServicesPackages(
  auth: AuthContextInput,
  services: { serviceId: string }[],
  packages: { packageId: string }[],
) {
  const serviceIds = [...new Set(services.map((item) => item.serviceId))];
  if (serviceIds.length > 0) {
    const count = await prisma.service.count({
      where: { id: { in: serviceIds }, businessId: auth.businessId },
    });
    if (count !== serviceIds.length) {
      throw new HttpError(400, "INVALID_SERVICES", "One or more selected services do not exist in this business");
    }
  }

  const packageIds = [...new Set(packages.map((item) => item.packageId))];
  if (packageIds.length > 0) {
    const count = await prisma.package.count({
      where: { id: { in: packageIds }, businessId: auth.businessId },
    });
    if (count !== packageIds.length) {
      throw new HttpError(400, "INVALID_PACKAGES", "One or more selected packages do not exist in this business");
    }
  }
}

// ------------------------------------------------------------------ update

export async function updateBooking(
  auth: AuthContextInput,
  bookingId: string,
  input: {
    type?: string;
    customerId?: string | null;
    branchId?: string;
    assignedTo?: string | null;
    startAt?: Date;
    endAt?: Date;
    guests?: number | null;
    note?: string | null;
    internalNote?: string | null;
    source?: string;
    totalAmount?: number | null;
    depositAmount?: number | null;
    resources?: BookingResourceSlot[];
    services?: { serviceId: string; quantity?: number; unitPrice?: number }[];
    packages?: { packageId: string; quantity?: number; price?: number }[];
  },
  ip: string | null,
) {
  const existing = await prisma.booking.findFirst({
    where: { id: bookingId, businessId: auth.businessId },
    include: bookingInclude(),
  });
  if (!existing) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }
  if (existing.status === "CANCELLED" || existing.status === "REJECTED" || existing.status === "COMPLETED") {
    throw new HttpError(409, "BOOKING_LOCKED", "This booking is closed and cannot be edited");
  }

  const startAt = input.startAt ?? existing.startAt;
  const endAt = input.endAt ?? existing.endAt;
  if (endAt <= startAt) {
    throw new HttpError(400, "INVALID_TIME", "End time must be after start time");
  }

  const branchId = input.branchId ?? existing.branchId;
  const customerId = input.customerId === undefined ? existing.customerId : input.customerId;
  const assignedTo = input.assignedTo === undefined ? existing.assignedTo : input.assignedTo;
  await assertRefs(auth, { branchId, customerId, assignedTo });

  const resources =
    input.resources === undefined
      ? existing.resources.map((item) => ({
          resourceId: item.resourceId,
          startAt: item.startAt,
          endAt: item.endAt,
          price: item.price,
        }))
      : input.resources.map((slot) => ({
          resourceId: slot.resourceId,
          startAt: slot.startAt ?? startAt,
          endAt: slot.endAt ?? endAt,
          price: slot.price,
        }));
  await assertResources(auth, resources);

  const conflicts = await findConflicts(auth.businessId, resources, bookingId);
  if (conflicts.length > 0) {
    throw new HttpError(409, "RESOURCE_CONFLICT", "One or more resources are already booked", {
      conflicts: conflicts.map((c) => ({
        resourceId: c.resourceId,
        resourceName: c.resourceName,
        bookingNumber: c.bookingNumber ?? null,
        kind: c.kind,
        startAt: c.startAt.toISOString(),
        endAt: c.endAt.toISOString(),
      })),
    });
  }

  const services = input.services === undefined ? undefined : input.services;
  const packages = input.packages === undefined ? undefined : input.packages;
  if (services || packages) {
    await assertServicesPackages(auth, services ?? [], packages ?? []);
  }

  const computed = computeTotals({
    resources,
    services: services ?? existing.services.map((item) => ({ quantity: item.quantity, unitPrice: item.unitPrice })),
    packages: packages ?? existing.packages.map((item) => ({ quantity: item.quantity, price: item.price })),
  });
  const totalAmount = input.totalAmount ?? computed;
  const depositAmount = input.depositAmount ?? existing.depositAmount;
  const remainingAmount = Math.max(totalAmount - depositAmount, 0);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        type: input.type as Booking["type"] | undefined,
        branch: { connect: { id: branchId } },
        customer: customerId ? { connect: { id: customerId } } : { disconnect: true },
        assignedToUser: assignedTo ? { connect: { id: assignedTo } } : { disconnect: true },
        startAt: input.startAt,
        endAt: input.endAt,
        guests: input.guests === undefined ? undefined : input.guests,
        note: input.note === undefined ? undefined : input.note,
        internalNote: input.internalNote === undefined ? undefined : input.internalNote,
        source: input.source as Booking["source"] | undefined,
        totalAmount,
        depositAmount,
        remainingAmount,
      },
    });

    if (input.resources !== undefined) {
      await tx.bookingResource.deleteMany({ where: { bookingId } });
      if (resources.length > 0) {
        await tx.bookingResource.createMany({
          data: resources.map((slot) => ({
            bookingId,
            resourceId: slot.resourceId,
            startAt: slot.startAt,
            endAt: slot.endAt,
            price: slot.price,
          })),
        });
      }
    }
    if (input.services !== undefined) {
      await tx.bookingService.deleteMany({ where: { bookingId } });
      if (services!.length > 0) {
        await tx.bookingService.createMany({
          data: services!.map((item) => ({
            bookingId,
            serviceId: item.serviceId,
            quantity: item.quantity ?? 1,
            unitPrice: item.unitPrice ?? 0,
          })),
        });
      }
    }
    if (input.packages !== undefined) {
      await tx.bookingPackage.deleteMany({ where: { bookingId } });
      if (packages!.length > 0) {
        await tx.bookingPackage.createMany({
          data: packages!.map((item) => ({
            bookingId,
            packageId: item.packageId,
            quantity: item.quantity ?? 1,
            price: item.price ?? 0,
          })),
        });
      }
    }
  });

  await reconcileResourceStatuses(resources.map((slot) => slot.resourceId));
  await reconcileResourceStatuses(existing.resources.map((item) => item.resourceId));

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "bookings.booking_updated",
    "booking",
    bookingId,
    { bookingNumber: existing.bookingNumber, ...input },
  );

  return getBooking(auth, bookingId);
}

// ------------------------------------------------------------------ status transitions

const STATUS_TRANSITIONS: Record<string, { from: BookingStatus[]; cancellation: boolean }> = {
  CONFIRMED: { from: ["PENDING"], cancellation: false },
  CHECKED_IN: { from: ["PENDING", "CONFIRMED"], cancellation: false },
  COMPLETED: { from: ["CONFIRMED", "CHECKED_IN"], cancellation: false },
  NO_SHOW: { from: ["PENDING", "CONFIRMED", "CHECKED_IN"], cancellation: true },
  CANCELLED: { from: ["PENDING", "CONFIRMED", "CHECKED_IN"], cancellation: true },
  REJECTED: { from: ["PENDING", "CONFIRMED"], cancellation: true },
};

export async function setBookingStatus(
  auth: AuthContextInput,
  bookingId: string,
  input: { status: string; reason?: string | null },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, businessId: auth.businessId },
    include: bookingInclude(),
  });
  if (!booking) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }

  const target = input.status as BookingStatus;
  const transition = STATUS_TRANSITIONS[target];
  if (!transition) {
    throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
  }
  if (!transition.from.includes(booking.status)) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot move a ${booking.status} booking to ${target}`,
    );
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: target,
      cancellationReason: transition.cancellation ? input.reason ?? booking.cancellationReason : null,
      cancelledAt: transition.cancellation ? new Date() : null,
    },
    include: bookingInclude(),
  });

  await reconcileResourceStatuses(booking.resources.map((item) => item.resourceId));

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    `bookings.booking_${target.toLowerCase()}`,
    "booking",
    bookingId,
    { bookingNumber: booking.bookingNumber, from: booking.status, to: target, reason: input.reason ?? undefined },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: `booking.${target.toLowerCase()}`,
    title: `Booking ${booking.bookingNumber} ${target.toLowerCase()}`,
    body: `${booking.customer?.name ?? "Walk-in"} · ${booking.type}`,
    data: { to: "/bookings", bookingId: booking.id },
  });

  return serializeBooking(updated);
}

// ------------------------------------------------------------------ availability

export async function listAvailability(
  auth: AuthContextInput,
  query: { resourceIds: string; from?: Date; to?: Date },
) {
  const ids = [...new Set(query.resourceIds.split(",").map((id) => id.trim()).filter(Boolean))].slice(0, 50);

  const resources = await prisma.resource.findMany({
    where: { id: { in: ids }, businessId: auth.businessId, active: true },
    select: { id: true, name: true, type: true, capacity: true, baseRate: true, status: true },
    orderBy: { name: "asc" },
  });

  const from = query.from ?? new Date(new Date().getTime() - 30 * 24 * 60 * 60 * 1000);
  const to = query.to ?? new Date(new Date().getTime() + 60 * 24 * 60 * 60 * 1000);

  const bookingResources = await prisma.bookingResource.findMany({
    where: {
      resourceId: { in: ids },
      status: "CONFIRMED",
      endAt: { gt: from },
      startAt: { lt: to },
      booking: { businessId: auth.businessId, status: { in: BLOCKING_BOOKING_STATUSES } },
    },
    include: {
      booking: { select: { id: true, bookingNumber: true, status: true, customer: { select: { name: true } } } },
    },
    orderBy: { startAt: "asc" },
  });

  const blockedPeriods = await prisma.blockedPeriod.findMany({
    where: { businessId: auth.businessId, resourceId: { in: ids }, endAt: { gt: from }, startAt: { lt: to } },
    orderBy: { startAt: "asc" },
  });

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    resources: resources.map((resource) => ({
      id: resource.id,
      name: resource.name,
      type: resource.type,
      capacity: resource.capacity,
      baseRate: resource.baseRate,
      status: resource.status,
    })),
    busy: bookingResources.map((item) => ({
      resourceId: item.resourceId,
      startAt: item.startAt.toISOString(),
      endAt: item.endAt.toISOString(),
      source: "booking",
      bookingNumber: item.booking.bookingNumber,
      bookingId: item.booking.id,
      status: item.booking.status,
      customerName: item.booking.customer?.name ?? null,
    })),
    blocked: blockedPeriods.map((item) => ({
      resourceId: item.resourceId,
      startAt: item.startAt.toISOString(),
      endAt: item.endAt.toISOString(),
      kind: item.kind,
      reason: item.reason,
    })),
  };
}

// ------------------------------------------------------------------ delete

export async function deleteBooking(auth: AuthContextInput, bookingId: string, ip: string | null) {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, businessId: auth.businessId },
    include: { resources: true, _count: { select: { payments: true } } },
  });
  if (!booking) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }
  if (booking._count.payments > 0) {
    throw new HttpError(409, "BOOKING_HAS_PAYMENTS", "This booking has payments and cannot be deleted");
  }
  if (booking.status === "CHECKED_IN" || booking.status === "COMPLETED") {
    throw new HttpError(409, "BOOKING_ACTIVE", "Completed or checked-in bookings cannot be deleted");
  }

  const resourceIds = booking.resources.map((item) => item.resourceId);
  await prisma.booking.delete({ where: { id: bookingId } });
  await reconcileResourceStatuses(resourceIds);

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "bookings.booking_deleted",
    "booking",
    bookingId,
    { bookingNumber: booking.bookingNumber },
  );

  return { ok: true };
}
