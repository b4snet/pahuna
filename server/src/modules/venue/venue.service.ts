import type { BookingStatus, Prisma, ResourceStatus } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";
import {
  bookingInclude,
  createBooking,
  deleteBooking,
  serializeBooking,
  setBookingStatus,
} from "../bookings/bookings.service.js";

// ------------------------------------------------------------------ helpers

function venueInclude() {
  return {
    ...bookingInclude(),
    eventType: { select: { id: true, name: true } },
  } satisfies Prisma.BookingInclude;
}

function asEvent(booking: Prisma.BookingGetPayload<{ include: ReturnType<typeof venueInclude> }>) {
  const halls = booking.resources
    .filter((item) => item.resource.type === "HALL" || item.resource.type === "SPACE")
    .map((item) => ({
      id: item.resource.id,
      name: item.resource.name,
      type: item.resource.type,
      baseRate: item.price,
    }));
  return {
    ...serializeBooking(booking),
    eventType: booking.eventType,
    halls,
  };
}

async function requireHall(auth: AuthContextInput, hallId: string) {
  const hall = await prisma.resource.findFirst({
    where: { id: hallId, businessId: auth.businessId, type: { in: ["HALL", "SPACE"] }, active: true },
    select: { id: true, name: true, baseRate: true },
  });
  if (!hall) {
    throw new HttpError(400, "INVALID_HALL", "The selected hall or space does not exist or is inactive");
  }
  return hall;
}

// ------------------------------------------------------------------ event types

export async function listEventTypes(auth: AuthContextInput) {
  return prisma.eventType.findMany({
    where: { businessId: auth.businessId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

export async function createEventType(
  auth: AuthContextInput,
  input: {
    name: string;
    description?: string | null;
    capacity?: number | null;
    basePrice?: number | null;
    color?: string;
    active?: boolean;
  },
  ip: string | null,
) {
  const eventType = await prisma.eventType.create({
    data: {
      business: { connect: { id: auth.businessId } },
      name: input.name,
      description: input.description ?? null,
      capacity: input.capacity ?? null,
      basePrice: input.basePrice ?? null,
      color: input.color ?? null,
      active: input.active ?? true,
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "venue.event_type_created",
    "event_type",
    eventType.id,
    { name: eventType.name },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "venue.event_type_created",
    title: `Event type created: ${eventType.name}`,
    body: "A new event type was added",
    data: { to: "/venue?tab=types" },
  });

  return eventType;
}

export async function updateEventType(
  auth: AuthContextInput,
  eventTypeId: string,
  input: {
    name?: string;
    description?: string | null;
    capacity?: number | null;
    basePrice?: number | null;
    color?: string;
    active?: boolean;
  },
  ip: string | null,
) {
  const existing = await prisma.eventType.findFirst({
    where: { id: eventTypeId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "EVENT_TYPE_NOT_FOUND", "Event type not found");
  }

  const eventType = await prisma.eventType.update({
    where: { id: eventTypeId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "venue.event_type_updated",
    "event_type",
    eventTypeId,
    { name: eventType.name },
  );
  return eventType;
}

export async function deleteEventType(auth: AuthContextInput, eventTypeId: string, ip: string | null) {
  const existing = await prisma.eventType.findFirst({
    where: { id: eventTypeId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "EVENT_TYPE_NOT_FOUND", "Event type not found");
  }

  await prisma.eventType.delete({ where: { id: eventTypeId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "venue.event_type_deleted",
    "event_type",
    eventTypeId,
    { name: existing.name },
  );
  return { ok: true };
}

// ------------------------------------------------------------------ halls

export async function listHalls(
  auth: AuthContextInput,
  query: { branchId?: string; status?: string; search?: string },
) {
  const where: Prisma.ResourceWhereInput = {
    businessId: auth.businessId,
    type: { in: ["HALL", "SPACE"] },
    active: true,
  };
  if (query.branchId) where.branchId = query.branchId;
  if (query.status) where.status = query.status as ResourceStatus;
  if (query.search?.trim()) {
    where.name = { contains: query.search.trim(), mode: "insensitive" };
  }

  return prisma.resource.findMany({
    where,
    select: {
      id: true,
      name: true,
      type: true,
      status: true,
      capacity: true,
      baseRate: true,
      amenities: true,
      branch: { select: { id: true, name: true } },
    },
    orderBy: [{ branchId: "asc" }, { name: "asc" }],
  });
}

// ------------------------------------------------------------------ events

export async function listEvents(
  auth: AuthContextInput,
  query: {
    status?: string;
    eventTypeId?: string;
    hallId?: string;
    branchId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    limit?: number;
  },
) {
  const where: Prisma.BookingWhereInput = { businessId: auth.businessId, type: "EVENT" };
  if (query.status) where.status = query.status as BookingStatus;
  if (query.eventTypeId) where.eventTypeId = query.eventTypeId;
  if (query.hallId) where.resources = { some: { resourceId: query.hallId } };
  if (query.branchId) where.branchId = query.branchId;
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
      { eventType: { name: { contains: search, mode: "insensitive" } } },
    ];
  }

  const events = await prisma.booking.findMany({
    where,
    include: venueInclude(),
    orderBy: [{ startAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return events.map(asEvent);
}

export async function getEvent(auth: AuthContextInput, eventId: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: eventId, businessId: auth.businessId, type: "EVENT" },
    include: venueInclude(),
  });
  if (!booking) {
    throw new HttpError(404, "EVENT_NOT_FOUND", "Event not found");
  }
  return asEvent(booking);
}

export async function createEvent(
  auth: AuthContextInput,
  input: {
    customerId?: string | null;
    branchId: string;
    eventTypeId?: string | null;
    hallIds: string[];
    assignedTo?: string | null;
    startAt: Date;
    endAt: Date;
    guests?: number | null;
    note?: string | null;
    internalNote?: string | null;
    source?: string;
    depositAmount?: number | null;
    services?: { serviceId: string; quantity?: number; unitPrice?: number }[];
    packages?: { packageId: string; quantity?: number; price?: number }[];
  },
  ip: string | null,
) {
  const halls: { id: string; baseRate: number | null }[] = [];
  for (const hallId of input.hallIds) {
    halls.push(await requireHall(auth, hallId));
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

  const created = await createBooking(
    auth,
    {
      type: "EVENT",
      customerId: input.customerId,
      branchId: input.branchId,
      eventTypeId: input.eventTypeId,
      assignedTo: input.assignedTo,
      startAt: input.startAt,
      endAt: input.endAt,
      guests: input.guests,
      note: input.note,
      internalNote: input.internalNote,
      source: input.source,
      depositAmount: input.depositAmount,
      resources: input.hallIds.map((hallId) => {
        const hall = halls.find((item) => item.id === hallId)!;
        return { resourceId: hallId, startAt: input.startAt, endAt: input.endAt, price: hall.baseRate ?? 0 };
      }),
      services: input.services,
      packages: input.packages,
    },
    ip,
  );

  return getEvent(auth, created.id);
}

export async function deleteEvent(auth: AuthContextInput, eventId: string, ip: string | null) {
  return deleteBooking(auth, eventId, ip);
}

const EVENT_TRANSITIONS: Record<string, string[]> = {
  CONFIRMED: ["PENDING"],
  CHECKED_IN: ["PENDING", "CONFIRMED"],
  COMPLETED: ["CONFIRMED", "CHECKED_IN"],
  NO_SHOW: ["PENDING", "CONFIRMED", "CHECKED_IN"],
  CANCELLED: ["PENDING", "CONFIRMED", "CHECKED_IN"],
};

export async function setEventStatus(
  auth: AuthContextInput,
  eventId: string,
  input: { status: string; reason?: string | null },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: eventId, businessId: auth.businessId, type: "EVENT" },
  });
  if (!booking) {
    throw new HttpError(404, "EVENT_NOT_FOUND", "Event not found");
  }
  const allowedFrom = EVENT_TRANSITIONS[input.status];
  if (!allowedFrom) {
    throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
  }
  if (!allowedFrom.includes(booking.status)) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot move a ${booking.status} event to ${input.status}`,
    );
  }

  await setBookingStatus(
    auth,
    eventId,
    {
      status: input.status as "CONFIRMED" | "CHECKED_IN" | "COMPLETED" | "NO_SHOW" | "CANCELLED",
      reason: input.reason,
    },
    ip,
  );

  return getEvent(auth, eventId);
}
