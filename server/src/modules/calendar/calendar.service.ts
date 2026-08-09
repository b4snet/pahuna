import type { BookingStatus, Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

const CALENDAR_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"];

export async function getCalendar(
  auth: AuthContextInput,
  query: { from: Date; to: Date; branchId?: string; resourceId?: string },
) {
  const where: Prisma.BookingWhereInput = {
    businessId: auth.businessId,
    status: { in: CALENDAR_STATUSES },
    startAt: { lt: query.to },
    endAt: { gt: query.from },
  };
  if (query.branchId) where.branchId = query.branchId;
  if (query.resourceId) where.resources = { some: { resourceId: query.resourceId } };

  const bookings = await prisma.booking.findMany({
    where,
    include: {
      customer: { select: { name: true } },
      branch: { select: { id: true, name: true } },
      resources: { include: { resource: { select: { id: true, name: true } } } },
    },
    orderBy: { startAt: "asc" },
  });

  return {
    from: query.from.toISOString(),
    to: query.to.toISOString(),
    events: bookings.map((booking) => ({
      id: booking.id,
      bookingNumber: booking.bookingNumber,
      type: booking.type,
      status: booking.status,
      startAt: booking.startAt.toISOString(),
      endAt: booking.endAt.toISOString(),
      guests: booking.guests,
      customerName: booking.customer?.name ?? null,
      branchId: booking.branchId,
      branchName: booking.branch?.name ?? null,
      resources: booking.resources.map((item) => ({ id: item.resource.id, name: item.resource.name })),
    })),
  };
}
