import type {
  HousekeepingStatus,
  HousekeepingType,
  Prisma,
  Priority,
  ResourceStatus,
} from "@prisma/client";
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

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVE_TASK_STATUSES: HousekeepingStatus[] = ["PENDING", "IN_PROGRESS"];

type BookingWithRelations = Prisma.BookingGetPayload<{ include: ReturnType<typeof bookingInclude> }>;

// ------------------------------------------------------------------ helpers

function asStay(booking: BookingWithRelations) {
  const roomResource =
    booking.resources.find((item) => item.resource.type === "ROOM") ?? booking.resources[0] ?? null;
  const nights = Math.max(
    1,
    Math.ceil((booking.endAt.getTime() - booking.startAt.getTime()) / DAY_MS),
  );
  return {
    ...serializeBooking(booking),
    room: roomResource
      ? { id: roomResource.resource.id, name: roomResource.resource.name, baseRate: roomResource.price }
      : null,
    nights,
  };
}

async function requireRoom(auth: AuthContextInput, roomId: string) {
  const room = await prisma.resource.findFirst({
    where: { id: roomId, businessId: auth.businessId, type: "ROOM", active: true },
    select: { id: true, name: true, baseRate: true, branchId: true },
  });
  if (!room) {
    throw new HttpError(400, "INVALID_ROOM", "The selected room does not exist or is inactive");
  }
  return room;
}

async function requireStaff(auth: AuthContextInput, userId: string) {
  const staff = await prisma.staff.findFirst({
    where: { userId, businessId: auth.businessId },
    select: { id: true },
  });
  if (!staff) {
    throw new HttpError(400, "INVALID_STAFF", "The assigned staff member does not belong to this business");
  }
}

function serializeTask<T extends Prisma.HousekeepingTaskGetPayload<{ include: { resource: { select: { id: true; name: true; type: true; status: true } }; assignee: { select: { id: true; name: true } } } }>>(task: T) {
  return {
    id: task.id,
    type: task.type,
    status: task.status,
    priority: task.priority,
    scheduledAt: task.scheduledAt?.toISOString() ?? null,
    completedAt: task.completedAt?.toISOString() ?? null,
    note: task.note,
    createdAt: task.createdAt.toISOString(),
    resource: task.resource,
    assignee: task.assignee,
  };
}

const housekeepingInclude = {
  resource: { select: { id: true, name: true, type: true, status: true } },
  assignee: { select: { id: true, name: true } },
} as const;

// ------------------------------------------------------------------ rooms

export async function listRooms(
  auth: AuthContextInput,
  query: { branchId?: string; status?: string; search?: string },
) {
  const where: Prisma.ResourceWhereInput = { businessId: auth.businessId, type: "ROOM", active: true };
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
      status: true,
      capacity: true,
      floor: true,
      baseRate: true,
      branch: { select: { id: true, name: true } },
    },
    orderBy: [{ branchId: "asc" }, { name: "asc" }],
  });
}

// ------------------------------------------------------------------ room types

export async function listRoomTypes(auth: AuthContextInput) {
  return prisma.roomType.findMany({
    where: { businessId: auth.businessId },
    orderBy: { name: "asc" },
  });
}

export async function createRoomType(
  auth: AuthContextInput,
  input: {
    name: string;
    description?: string | null;
    capacityAdults?: number | null;
    capacityChildren?: number | null;
    baseRate?: number | null;
    amenities?: string[];
    active?: boolean;
  },
  ip: string | null,
) {
  const roomType = await prisma.roomType.create({
    data: {
      business: { connect: { id: auth.businessId } },
      name: input.name,
      description: input.description ?? null,
      capacityAdults: input.capacityAdults ?? null,
      capacityChildren: input.capacityChildren ?? null,
      baseRate: input.baseRate ?? null,
      amenities: input.amenities ?? [],
      active: input.active ?? true,
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.room_type_created",
    "room_type",
    roomType.id,
    { name: roomType.name },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "hotel.room_type_created",
    title: `Room type created: ${roomType.name}`,
    body: "A new room type was added",
    data: { to: "/hotel?tab=rooms" },
  });

  return roomType;
}

export async function updateRoomType(
  auth: AuthContextInput,
  roomTypeId: string,
  input: {
    name?: string;
    description?: string | null;
    capacityAdults?: number | null;
    capacityChildren?: number | null;
    baseRate?: number | null;
    amenities?: string[];
    active?: boolean;
  },
  ip: string | null,
) {
  const existing = await prisma.roomType.findFirst({
    where: { id: roomTypeId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "ROOM_TYPE_NOT_FOUND", "Room type not found");
  }

  const roomType = await prisma.roomType.update({
    where: { id: roomTypeId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.capacityAdults !== undefined ? { capacityAdults: input.capacityAdults } : {}),
      ...(input.capacityChildren !== undefined ? { capacityChildren: input.capacityChildren } : {}),
      ...(input.baseRate !== undefined ? { baseRate: input.baseRate } : {}),
      ...(input.amenities !== undefined ? { amenities: input.amenities } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.room_type_updated",
    "room_type",
    roomTypeId,
    { name: roomType.name },
  );
  return roomType;
}

export async function deleteRoomType(auth: AuthContextInput, roomTypeId: string, ip: string | null) {
  const existing = await prisma.roomType.findFirst({
    where: { id: roomTypeId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "ROOM_TYPE_NOT_FOUND", "Room type not found");
  }

  await prisma.roomType.delete({ where: { id: roomTypeId } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.room_type_deleted",
    "room_type",
    roomTypeId,
    { name: existing.name },
  );
  return { ok: true };
}

// ------------------------------------------------------------------ stays

export async function listStays(
  auth: AuthContextInput,
  query: {
    status?: string;
    customerId?: string;
    roomId?: string;
    branchId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    limit?: number;
  },
) {
  const where: Prisma.BookingWhereInput = { businessId: auth.businessId, type: "STAY" };
  if (query.status) where.status = query.status as Prisma.BookingWhereInput["status"];
  if (query.customerId) where.customerId = query.customerId;
  if (query.roomId) where.resources = { some: { resourceId: query.roomId } };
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
    ];
  }

  const stays = await prisma.booking.findMany({
    where,
    include: bookingInclude(),
    orderBy: [{ startAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return stays.map(asStay);
}

export async function getStay(auth: AuthContextInput, stayId: string) {
  const booking = await prisma.booking.findFirst({
    where: { id: stayId, businessId: auth.businessId, type: "STAY" },
    include: bookingInclude(),
  });
  if (!booking) {
    throw new HttpError(404, "STAY_NOT_FOUND", "Stay not found");
  }
  return asStay(booking);
}

export async function createStay(
  auth: AuthContextInput,
  input: {
    customerId?: string | null;
    branchId: string;
    roomId: string;
    assignedTo?: string | null;
    checkIn: Date;
    checkOut: Date;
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
  const room = await requireRoom(auth, input.roomId);
  if (input.assignedTo) {
    await requireStaff(auth, input.assignedTo);
  }

  const nights = Math.max(1, Math.ceil((input.checkOut.getTime() - input.checkIn.getTime()) / DAY_MS));
  const price = (room.baseRate ?? 0) * nights;

  const created = await createBooking(
    auth,
    {
      type: "STAY",
      customerId: input.customerId,
      branchId: input.branchId,
      assignedTo: input.assignedTo,
      startAt: input.checkIn,
      endAt: input.checkOut,
      guests: input.guests,
      note: input.note,
      internalNote: input.internalNote,
      source: input.source,
      depositAmount: input.depositAmount,
      resources: [
        { resourceId: input.roomId, startAt: input.checkIn, endAt: input.checkOut, price },
      ],
      services: input.services,
      packages: input.packages,
    },
    ip,
  );

  return getStay(auth, created.id);
}

export async function deleteStay(auth: AuthContextInput, stayId: string, ip: string | null) {
  return deleteBooking(auth, stayId, ip);
}

const STAY_TRANSITIONS: Record<string, string[]> = {
  CONFIRMED: ["PENDING"],
  CHECKED_IN: ["PENDING", "CONFIRMED"],
  COMPLETED: ["CONFIRMED", "CHECKED_IN"],
  NO_SHOW: ["PENDING", "CONFIRMED", "CHECKED_IN"],
  CANCELLED: ["PENDING", "CONFIRMED", "CHECKED_IN"],
};

export async function setStayStatus(
  auth: AuthContextInput,
  stayId: string,
  input: { status: string; reason?: string | null },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: stayId, businessId: auth.businessId, type: "STAY" },
    include: bookingInclude(),
  });
  if (!booking) {
    throw new HttpError(404, "STAY_NOT_FOUND", "Stay not found");
  }
  const allowedFrom = STAY_TRANSITIONS[input.status];
  if (!allowedFrom) {
    throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
  }
  if (!allowedFrom.includes(booking.status)) {
    throw new HttpError(
      409,
      "INVALID_TRANSITION",
      `Cannot move a ${booking.status} stay to ${input.status}`,
    );
  }

  const roomIds = booking.resources.map((item) => item.resourceId);

  if (input.status === "COMPLETED") {
    for (const roomId of roomIds) {
      await prisma.resource.update({ where: { id: roomId }, data: { status: "CLEANING" } });
    }
    await setBookingStatus(auth, stayId, { status: "COMPLETED", reason: input.reason }, ip);
    for (const roomId of roomIds) {
      await ensureTurnoverTask(auth, stayId, roomId);
    }
  } else {
    await setBookingStatus(auth, stayId, { status: input.status as "CONFIRMED" | "CHECKED_IN" | "NO_SHOW" | "CANCELLED", reason: input.reason }, ip);
  }

  return getStay(auth, stayId);
}

async function ensureTurnoverTask(auth: AuthContextInput, stayId: string, roomId: string) {
  const existing = await prisma.housekeepingTask.findFirst({
    where: { resourceId: roomId, type: "TURNOVER", status: { in: ACTIVE_TASK_STATUSES } },
    select: { id: true },
  });
  if (existing) return;

  const room = await prisma.resource.findUnique({ where: { id: roomId }, select: { branchId: true } });
  if (!room) return;

  const task = await prisma.housekeepingTask.create({
    data: {
      business: { connect: { id: auth.businessId } },
      branch: { connect: { id: room.branchId } },
      resource: { connect: { id: roomId } },
      type: "TURNOVER",
      priority: "MEDIUM",
      note: `Auto-generated after checkout (stay ${stayId})`,
    },
  });
  await notifyBusiness({
    businessId: auth.businessId,
    type: "hotel.housekeeping_created",
    title: "Turnover task created",
    body: "A room is ready for housekeeping",
    data: { to: "/hotel?tab=housekeeping", taskId: task.id },
  });
}

// ------------------------------------------------------------------ housekeeping

export async function listHousekeeping(
  auth: AuthContextInput,
  query: {
    status?: string;
    type?: string;
    resourceId?: string;
    assignedTo?: string;
    limit?: number;
  },
) {
  const where: Prisma.HousekeepingTaskWhereInput = { businessId: auth.businessId };
  if (query.status) where.status = query.status as HousekeepingStatus;
  if (query.type) where.type = query.type as HousekeepingType;
  if (query.resourceId) where.resourceId = query.resourceId;
  if (query.assignedTo) where.assignedTo = query.assignedTo;

  const tasks = await prisma.housekeepingTask.findMany({
    where,
    include: housekeepingInclude,
    orderBy: [{ createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return tasks.map(serializeTask);
}

export async function createHousekeepingTask(
  auth: AuthContextInput,
  input: {
    resourceId: string;
    type?: string;
    priority?: string;
    assignedTo?: string | null;
    scheduledAt?: Date | null;
    note?: string | null;
  },
  ip: string | null,
) {
  const resource = await prisma.resource.findFirst({
    where: { id: input.resourceId, businessId: auth.businessId, active: true },
    select: { id: true, branchId: true, name: true },
  });
  if (!resource) {
    throw new HttpError(400, "INVALID_RESOURCE", "The selected resource does not exist or is inactive");
  }
  if (input.assignedTo) {
    await requireStaff(auth, input.assignedTo);
  }

  const task = await prisma.housekeepingTask.create({
    data: {
      businessId: auth.businessId,
      branchId: resource.branchId,
      resourceId: resource.id,
      type: (input.type ?? "CLEANING") as HousekeepingType,
      priority: (input.priority ?? "MEDIUM") as Priority,
      assignedTo: input.assignedTo ?? null,
      scheduledAt: input.scheduledAt ?? null,
      note: input.note ?? null,
    },
    include: housekeepingInclude,
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.housekeeping_created",
    "resource",
    resource.id,
    { taskId: task.id, type: task.type, resourceName: resource.name },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "hotel.housekeeping_created",
    title: `Housekeeping task created: ${resource.name}`,
    body: `${task.type} · ${task.priority} priority`,
    data: { to: "/hotel?tab=housekeeping", taskId: task.id },
  });

  return serializeTask(task);
}

export async function updateHousekeepingTask(
  auth: AuthContextInput,
  taskId: string,
  input: {
    type?: string;
    priority?: string;
    assignedTo?: string | null;
    scheduledAt?: Date | null;
    note?: string | null;
  },
  ip: string | null,
) {
  const existing = await prisma.housekeepingTask.findFirst({
    where: { id: taskId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "TASK_NOT_FOUND", "Housekeeping task not found");
  }
  if (input.assignedTo) {
    await requireStaff(auth, input.assignedTo);
  }

  const task = await prisma.housekeepingTask.update({
    where: { id: taskId },
    data: {
      ...(input.type !== undefined ? { type: input.type as HousekeepingType } : {}),
      ...(input.priority !== undefined ? { priority: input.priority as Priority } : {}),
      ...(input.assignedTo !== undefined ? { assignedTo: input.assignedTo } : {}),
      ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    },
    include: housekeepingInclude,
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.housekeeping_updated",
    "resource",
    task.resourceId,
    { taskId, type: task.type },
  );
  return serializeTask(task);
}

export async function setHousekeepingStatus(
  auth: AuthContextInput,
  taskId: string,
  input: { status: string },
  ip: string | null,
) {
  const existing = await prisma.housekeepingTask.findFirst({
    where: { id: taskId, businessId: auth.businessId },
    include: housekeepingInclude,
  });
  if (!existing) {
    throw new HttpError(404, "TASK_NOT_FOUND", "Housekeeping task not found");
  }
  if (existing.status === "COMPLETED" || (existing.status === "CANCELLED" && input.status === "CANCELLED")) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot move a ${existing.status} task to ${input.status}`);
  }

  const task = await prisma.housekeepingTask.update({
    where: { id: taskId },
    data: {
      status: input.status as HousekeepingStatus,
      completedAt: input.status === "COMPLETED" ? new Date() : null,
    },
    include: housekeepingInclude,
  });

  if (input.status === "COMPLETED" && existing.resource.type === "ROOM") {
    await releaseCleanedRoom(existing.resourceId);
  }

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "hotel.housekeeping_status",
    "resource",
    existing.resourceId,
    { taskId, from: existing.status, to: task.status },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "hotel.housekeeping_status",
    title: `Task ${task.status.toLowerCase()}: ${existing.resource.name}`,
    body: `${task.type} housekeeping task`,
    data: { to: "/hotel?tab=housekeeping", taskId: task.id },
  });

  return serializeTask(task);
}

async function releaseCleanedRoom(resourceId: string) {
  const activeTasks = await prisma.housekeepingTask.findFirst({
    where: { resourceId, status: { in: ACTIVE_TASK_STATUSES } },
    select: { id: true },
  });
  if (activeTasks) return;

  const resource = await prisma.resource.findUnique({ where: { id: resourceId } });
  if (!resource || resource.status !== "CLEANING") return;

  await prisma.resource.update({ where: { id: resourceId }, data: { status: "AVAILABLE" } });
}
