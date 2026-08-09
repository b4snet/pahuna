import { Prisma } from "@prisma/client";
import type { BookingStatus, OrderStatus, PaymentMethod, Prisma as P } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import { syncPaymentStatus } from "../finance/finance.service.js";
import {
  ensurePortalUser,
  findOrCreateCustomer,
  generateToken,
  readPortalConfig,
} from "./portal.service.js";

const BLOCKING_BOOKING_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN", "COMPLETED"];
const ACTIVE_BOOKING_STATUSES: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN"];
const OPEN_ORDER_STATUSES: OrderStatus[] = ["OPEN", "PREPARING", "READY", "SERVED"];

async function loadPublicBusiness(slug: string, requireBooking: boolean) {
  const business = await prisma.business.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      businessType: true,
      address: true,
      phone: true,
      email: true,
      website: true,
      currency: true,
      timezone: true,
      status: true,
      publicEnabled: true,
      config: true,
    },
  });
  if (!business || business.status === "SUSPENDED" || !business.publicEnabled) {
    throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business not found");
  }
  const flags = readPortalConfig(business.config);
  if (requireBooking && !flags.publicBookingEnabled) {
    throw new HttpError(409, "PORTAL_DISABLED", "Online booking is not available for this business");
  }
  return { business, flags };
}

export async function getPublicBusiness(slug: string) {
  const { business, flags } = await loadPublicBusiness(slug, false);

  const branches = await prisma.branch.findMany({
    where: { businessId: business.id, active: true },
    select: {
      id: true,
      name: true,
      address: true,
      resources: {
        where: { active: true },
        select: { id: true, name: true, type: true, capacity: true, baseRate: true },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    id: business.id,
    slug: business.slug,
    name: business.name,
    businessType: business.businessType,
    address: business.address,
    phone: business.phone,
    email: business.email,
    website: business.website,
    currency: business.currency,
    timezone: business.timezone,
    publicBookingEnabled: flags.publicBookingEnabled,
    qrOrderingEnabled: flags.qrOrderingEnabled,
    branches,
  };
}

export async function getPublicAvailability(
  slug: string,
  query: { branchId?: string; resourceIds?: string; from?: Date; to?: Date },
) {
  const { business } = await loadPublicBusiness(slug, false);

  const resourceWhere: P.ResourceWhereInput = { businessId: business.id, active: true };
  if (query.branchId) resourceWhere.branchId = query.branchId;
  const ids = query.resourceIds
    ? [...new Set(query.resourceIds.split(",").map((id) => id.trim()).filter(Boolean))].slice(0, 50)
    : [];
  if (ids.length > 0) resourceWhere.id = { in: ids };

  const resources = await prisma.resource.findMany({
    where: resourceWhere,
    select: { id: true, name: true, type: true, capacity: true, baseRate: true, status: true },
    orderBy: [{ branchId: "asc" }, { sortOrder: "asc" }],
  });

  const resourceIdList = resources.map((r) => r.id);
  if (resourceIdList.length === 0) {
    return { from: null, to: null, resources: [], busy: [], blocked: [] };
  }

  const from = query.from ?? new Date();
  const to = query.to ?? new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

  const [bookingResources, blockedPeriods] = await Promise.all([
    prisma.bookingResource.findMany({
      where: {
        resourceId: { in: resourceIdList },
        status: "CONFIRMED",
        endAt: { gt: from },
        startAt: { lt: to },
        booking: { businessId: business.id, status: { in: BLOCKING_BOOKING_STATUSES } },
      },
      select: {
        resourceId: true,
        startAt: true,
        endAt: true,
        booking: { select: { bookingNumber: true } },
      },
      orderBy: { startAt: "asc" },
    }),
    prisma.blockedPeriod.findMany({
      where: { businessId: business.id, resourceId: { in: resourceIdList }, endAt: { gt: from }, startAt: { lt: to } },
      select: { resourceId: true, startAt: true, endAt: true, kind: true, reason: true },
      orderBy: { startAt: "asc" },
    }),
  ]);

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    resources,
    busy: bookingResources.map((item) => ({
      resourceId: item.resourceId,
      startAt: item.startAt.toISOString(),
      endAt: item.endAt.toISOString(),
      bookingNumber: item.booking.bookingNumber,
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

function inferBookingType(resourceTypes: string[]): string {
  if (resourceTypes.some((t) => t === "HALL" || t === "SPACE")) return "EVENT";
  if (resourceTypes.some((t) => t === "ROOM")) return "STAY";
  if (resourceTypes.some((t) => t === "TABLE")) return "DINING";
  return "RESERVATION";
}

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

export async function createPublicBooking(
  slug: string,
  input: { branchId: string; resourceIds: string[]; startAt: Date; endAt: Date; guests?: number | null; note?: string; customer?: { name?: string; phone?: string; email?: string } },
  ip: string | null,
) {
  const { business } = await loadPublicBusiness(slug, true);

  if (input.endAt <= input.startAt) {
    throw new HttpError(400, "INVALID_TIME", "End time must be after start time");
  }
  if (input.startAt.getTime() < Date.now() - 60_000) {
    throw new HttpError(400, "INVALID_TIME", "Booking start time must be in the future");
  }

  const branch = await prisma.branch.findFirst({
    where: { id: input.branchId, businessId: business.id, active: true },
    select: { id: true },
  });
  if (!branch) throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist");

  const ids = [...new Set(input.resourceIds)];
  const resources = await prisma.resource.findMany({
    where: { id: { in: ids }, businessId: business.id, branchId: branch.id, active: true },
    select: { id: true, name: true, type: true, baseRate: true, status: true },
  });
  if (resources.length !== ids.length) {
    throw new HttpError(400, "INVALID_RESOURCES", "One or more selected resources are not available");
  }

  const slots = resources.map((r) => ({ resourceId: r.id, startAt: input.startAt, endAt: input.endAt, price: r.baseRate ?? 0 }));
  const conflicts = await prisma.bookingResource.findMany({
    where: {
      resourceId: { in: ids },
      status: "CONFIRMED",
      startAt: { lt: input.endAt },
      endAt: { gt: input.startAt },
      booking: { businessId: business.id, status: { in: BLOCKING_BOOKING_STATUSES } },
    },
    select: { resourceId: true, startAt: true, endAt: true, booking: { select: { bookingNumber: true } } },
  });
  const blocked = await prisma.blockedPeriod.findMany({
    where: {
      businessId: business.id,
      resourceId: { in: ids },
      startAt: { lt: input.endAt },
      endAt: { gt: input.startAt },
    },
    select: { resourceId: true, startAt: true, endAt: true },
  });
  if (conflicts.length > 0 || blocked.length > 0) {
    throw new HttpError(409, "RESOURCE_CONFLICT", "One or more resources are already booked", {
      conflicts: conflicts.map((c) => ({
        resourceId: c.resourceId,
        bookingNumber: c.booking.bookingNumber,
        startAt: c.startAt.toISOString(),
        endAt: c.endAt.toISOString(),
      })),
      blocked: blocked.map((b) => ({
        resourceId: b.resourceId,
        startAt: b.startAt.toISOString(),
        endAt: b.endAt.toISOString(),
      })),
    });
  }

  const portalUserId = await ensurePortalUser(business.id);
  let customerId: string | undefined;
  if (input.customer && (input.customer.name || input.customer.phone || input.customer.email)) {
    customerId = await findOrCreateCustomer(business.id, input.customer, portalUserId);
  }

  const totalAmount = slots.reduce((sum, slot) => sum + (slot.price ?? 0), 0);
  const type = inferBookingType(resources.map((r) => r.type));

  const data: P.BookingCreateInput = {
    business: { connect: { id: business.id } },
    branch: { connect: { id: branch.id } },
    bookingNumber: await nextBookingNumber(business.id),
    type: type as P.BookingCreateInput["type"],
    status: "PENDING",
    customer: customerId ? { connect: { id: customerId } } : undefined,
    createdByUser: { connect: { id: portalUserId } },
    startAt: input.startAt,
    endAt: input.endAt,
    guests: input.guests,
    note: input.note,
    source: "ONLINE",
    channel: "online",
    accessToken: generateToken(),
    totalAmount,
    depositAmount: 0,
    remainingAmount: totalAmount,
    resources: { create: slots.map((slot) => ({ resourceId: slot.resourceId, startAt: slot.startAt, endAt: slot.endAt, price: slot.price })) },
  };

  let booking;
  try {
    booking = await prisma.booking.create({
      data,
      select: {
        id: true,
        bookingNumber: true,
        type: true,
        status: true,
        startAt: true,
        endAt: true,
        guests: true,
        totalAmount: true,
        depositAmount: true,
        remainingAmount: true,
        paymentStatus: true,
        accessToken: true,
      },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && String((error as { code: string }).code) === "P2002") {
      data.bookingNumber = await nextBookingNumber(business.id);
      booking = await prisma.booking.create({
        data,
        select: {
          id: true,
          bookingNumber: true,
          type: true,
          status: true,
          startAt: true,
          endAt: true,
          guests: true,
          totalAmount: true,
          depositAmount: true,
          remainingAmount: true,
          paymentStatus: true,
          accessToken: true,
        },
      });
    } else {
      throw error;
    }
  }

  await Promise.all(
    resources.map((r) =>
      prisma.resource
        .updateMany({
          where: { id: r.id, status: { in: ["AVAILABLE", "RESERVED"] } },
          data: { status: "RESERVED" },
        })
        .catch(() => undefined),
    ),
  );

  await makeAudit({ businessId: business.id, userId: portalUserId }, ip)(
    "portal.booking_created",
    "booking",
    booking.id,
    { bookingNumber: booking.bookingNumber, type: booking.type, source: "online" },
  );
  await notifyBusiness({
    businessId: business.id,
    type: "booking.created",
    title: `New online booking ${booking.bookingNumber}`,
    body: `${booking.type} · ${input.customer?.name ?? "Guest"} requested ${booking.totalAmount}.`,
    data: { to: "/bookings", bookingId: booking.id },
  });

  return {
    id: booking.id,
    bookingNumber: booking.bookingNumber,
    type: booking.type,
    status: booking.status,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    guests: booking.guests,
    totalAmount: booking.totalAmount,
    depositAmount: booking.depositAmount,
    remainingAmount: booking.remainingAmount,
    paymentStatus: booking.paymentStatus,
    accessToken: booking.accessToken!,
  };
}

export async function getPublicBooking(token: string) {
  const booking = await prisma.booking.findUnique({
    where: { accessToken: token },
    select: {
      id: true,
      bookingNumber: true,
      type: true,
      status: true,
      startAt: true,
      endAt: true,
      guests: true,
      note: true,
      totalAmount: true,
      depositAmount: true,
      remainingAmount: true,
      paymentStatus: true,
      cancelledAt: true,
    },
  });
  if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  return {
    id: booking.id,
    bookingNumber: booking.bookingNumber,
    type: booking.type,
    status: booking.status,
    startAt: booking.startAt.toISOString(),
    endAt: booking.endAt.toISOString(),
    guests: booking.guests,
    note: booking.note,
    totalAmount: booking.totalAmount,
    depositAmount: booking.depositAmount,
    remainingAmount: booking.remainingAmount,
    paymentStatus: booking.paymentStatus,
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  };
}

export async function cancelPublicBooking(token: string, ip: string | null) {
  const booking = await prisma.booking.findUnique({
    where: { accessToken: token },
    select: { id: true, businessId: true, bookingNumber: true, status: true, resources: { select: { resourceId: true } } },
  });
  if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  if (booking.status !== "PENDING" && booking.status !== "CONFIRMED") {
    throw new HttpError(409, "INVALID_TRANSITION", "This booking can no longer be cancelled online");
  }

  const portalUserId = await ensurePortalUser(booking.businessId);
  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED", cancellationReason: "Cancelled by customer", cancelledAt: new Date() },
    select: { id: true },
  });

  const resourceIds = booking.resources.map((r) => r.resourceId);
  await Promise.all(
    resourceIds.map((rid) =>
      prisma.resource
        .updateMany({
          where: { id: rid, status: { in: ["RESERVED", "OCCUPIED"] } },
          data: { status: "AVAILABLE" },
        })
        .catch(() => undefined),
    ),
  );

  await makeAudit({ businessId: booking.businessId, userId: portalUserId }, ip)(
    "portal.booking_cancelled",
    "booking",
    updated.id,
    { bookingNumber: booking.bookingNumber, source: "customer" },
  );
  await notifyBusiness({
    businessId: booking.businessId,
    type: "booking.cancelled",
    title: `Booking ${booking.bookingNumber} cancelled online`,
    body: "The customer cancelled this booking through the portal.",
    data: { to: "/bookings", bookingId: booking.id },
  });

  return { ok: true };
}

// ------------------------------------------------------------------ payment links

async function loadPaymentLink(token: string) {
  const link = await prisma.portalLink.findUnique({
    where: { token },
    include: { booking: true, business: { select: { id: true, name: true, currency: true, publicEnabled: true } } },
  });
  if (!link || link.kind !== "PAYMENT") throw new HttpError(404, "LINK_NOT_FOUND", "Payment link not found");
  if (!link.business.publicEnabled) throw new HttpError(404, "LINK_NOT_FOUND", "Payment link not found");
  if (link.status === "CANCELLED") throw new HttpError(410, "LINK_CANCELLED", "This payment link was revoked");
  if (link.status === "USED") throw new HttpError(410, "LINK_USED", "This payment link has already been used");
  if (link.expiresAt && link.expiresAt < new Date()) {
    throw new HttpError(410, "LINK_EXPIRED", "This payment link has expired");
  }
  if (link.status !== "ACTIVE") throw new HttpError(410, "LINK_INACTIVE", "This payment link is not active");
  if (!link.booking || link.bookingId == null) throw new HttpError(404, "LINK_NOT_FOUND", "Payment link not found");
  return link;
}

async function payableFor(link: P.PortalLinkGetPayload<{ include: { booking: true } }>) {
  const booking = link.booking!;
  const paidRow = await prisma.payment.aggregate({
    where: { bookingId: booking.id, status: "SUCCESS" },
    _sum: { amount: true },
  });
  const paid = paidRow._sum.amount ?? 0;
  const outstanding = Math.max(booking.totalAmount - paid, 0);
  if (link.amountType === "DEPOSIT") {
    return Math.min(link.amount ?? booking.depositAmount, outstanding);
  }
  return outstanding;
}

export async function resolvePaymentLink(token: string) {
  const link = await loadPaymentLink(token);
  const booking = link.booking!;
  const amount = await payableFor(link);

  return {
    token: link.token,
    label: link.label,
    amountType: link.amountType,
    amount,
    currency: link.business.currency,
    business: { id: link.business.id, name: link.business.name },
    booking: {
      id: booking.id,
      bookingNumber: booking.bookingNumber,
      type: booking.type,
      status: booking.status,
      startAt: booking.startAt.toISOString(),
      endAt: booking.endAt.toISOString(),
      totalAmount: booking.totalAmount,
      depositAmount: booking.depositAmount,
      remainingAmount: booking.remainingAmount,
      paymentStatus: booking.paymentStatus,
    },
  };
}

export async function payPaymentLink(
  token: string,
  input: { method: string; reference?: string; name?: string; phone?: string },
  ip: string | null,
) {
  const link = await loadPaymentLink(token);
  const booking = link.booking!;
  if (booking.status === "CANCELLED" || booking.status === "REJECTED") {
    throw new HttpError(409, "BOOKING_CLOSED", "This booking is closed and cannot accept payments");
  }
  const amount = await payableFor(link);
  if (amount <= 0) {
    throw new HttpError(409, "NOTHING_DUE", "There is nothing left to pay on this booking");
  }

  const portalUserId = await ensurePortalUser(link.business.id);
  let customerId = booking.customerId ?? null;
  if (!customerId && (input.name || input.phone)) {
    customerId = await findOrCreateCustomer(link.business.id, { name: input.name, phone: input.phone }, portalUserId);
  }

  let paymentId = "";
  await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        businessId: link.business.id,
        bookingId: booking.id,
        customerId,
        amount,
        method: input.method as PaymentMethod,
        status: "SUCCESS",
        reference: input.reference,
        note: "Paid via customer payment link",
        receivedBy: portalUserId,
        receivedAt: new Date(),
      },
    });
    paymentId = payment.id;
    if (customerId) {
      await tx.booking.update({ where: { id: booking.id }, data: { customerId } });
    }
    await syncPaymentStatus(tx, { bookingId: booking.id, total: booking.totalAmount });
    await tx.portalLink.update({ where: { id: link.id }, data: { status: "USED", usedAt: new Date() } });
  });

  const bookingFresh = await prisma.booking.findUniqueOrThrow({
    where: { id: booking.id },
    select: { bookingNumber: true, paymentStatus: true },
  });

  await makeAudit({ businessId: link.business.id, userId: portalUserId }, ip)(
    "portal.payment_recorded",
    "payment",
    paymentId,
    { bookingNumber: bookingFresh.bookingNumber, amount, method: input.method, source: "payment link" },
  );
  await notifyBusiness({
    businessId: link.business.id,
    type: "booking.payment_recorded",
    title: `Online payment for ${bookingFresh.bookingNumber}`,
    body: `${amount} via ${input.method} (portal link).`,
    data: { to: "/finance", bookingId: booking.id },
  });

  return {
    paymentId,
    amount,
    method: input.method,
    status: "SUCCESS",
    bookingNumber: bookingFresh.bookingNumber,
    paymentStatus: bookingFresh.paymentStatus,
  };
}

// ------------------------------------------------------------------ QR ordering

async function loadTableLink(token: string) {
  const link = await prisma.portalLink.findUnique({
    where: { token },
    include: {
      business: { select: { id: true, name: true, currency: true, publicEnabled: true, config: true } },
      resource: { select: { id: true, name: true, branchId: true, status: true } },
      booking: false,
    },
  });
  if (!link || link.kind !== "TABLE") throw new HttpError(404, "LINK_NOT_FOUND", "QR table link not found");
  if (!link.business.publicEnabled) throw new HttpError(404, "LINK_NOT_FOUND", "QR table link not found");
  if (link.status === "CANCELLED") throw new HttpError(410, "LINK_CANCELLED", "This table link was revoked");
  if (link.expiresAt && link.expiresAt < new Date()) {
    throw new HttpError(410, "LINK_EXPIRED", "This table link has expired");
  }
  if (link.status !== "ACTIVE") throw new HttpError(410, "LINK_INACTIVE", "This table link is not active");
  if (!link.resource || link.resourceId == null) throw new HttpError(404, "LINK_NOT_FOUND", "QR table link not found");
  return link;
}

export async function getTableMenu(token: string) {
  const link = await loadTableLink(token);
  const resource = link.resource!;
  const flags = readPortalConfig(link.business.config);
  if (!flags.qrOrderingEnabled) {
    throw new HttpError(409, "PORTAL_DISABLED", "QR ordering is not enabled for this business");
  }

  const branch = await prisma.branch.findFirst({
    where: { id: resource.branchId, businessId: link.business.id },
    select: { id: true, name: true },
  });

  const categories = await prisma.menuCategory.findMany({
    where: { businessId: link.business.id, active: true },
    select: {
      id: true,
      name: true,
      items: {
        where: { available: true, OR: [{ branchId: null }, { branchId: resource.branchId }] },
        select: { id: true, name: true, description: true, price: true, available: true, sortOrder: true },
        orderBy: { sortOrder: "asc" },
      },
    },
    orderBy: { sortOrder: "asc" },
  });

  return {
    token: link.token,
    business: { id: link.business.id, name: link.business.name, currency: link.business.currency },
    branch: branch ?? { id: resource.branchId, name: "" },
    table: { id: resource.id, name: resource.name },
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      items: c.items.map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        price: item.price,
        available: item.available,
      })),
    })),
  };
}

async function nextOrderNumber(businessId: string): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `ORD-${year}-`;
  const last = await prisma.order.findFirst({
    where: { businessId, orderNumber: { startsWith: prefix } },
    orderBy: { orderNumber: "desc" },
    select: { orderNumber: true },
  });
  const lastSeq = last ? Number(last.orderNumber.slice(prefix.length)) : 0;
  return `${prefix}${String(lastSeq + 1).padStart(6, "0")}`;
}

export async function createTableOrder(
  token: string,
  input: {
    customer?: { name?: string; phone?: string; email?: string };
    items: { menuItemId: string; quantity: number; notes?: string }[];
  },
  ip: string | null,
) {
  const link = await loadTableLink(token);
  const resource = link.resource!;
  const flags = readPortalConfig(link.business.config);
  if (!flags.qrOrderingEnabled) {
    throw new HttpError(409, "PORTAL_DISABLED", "QR ordering is not enabled for this business");
  }

  const itemIds = [...new Set(input.items.map((item) => item.menuItemId))];
  const menuItems = await prisma.menuItem.findMany({
    where: {
      id: { in: itemIds },
      businessId: link.business.id,
      available: true,
      OR: [{ branchId: null }, { branchId: resource.branchId }],
    },
    select: { id: true, name: true, price: true },
  });
  if (menuItems.length !== itemIds.length) {
    throw new HttpError(400, "INVALID_MENU_ITEMS", "One or more menu items are not available");
  }
  const priceMap = new Map(menuItems.map((item) => [item.id, item]));
  const orderItems = input.items.map((item) => {
    const menu = priceMap.get(item.menuItemId)!;
    return {
      menuItemId: menu.id,
      name: menu.name,
      quantity: item.quantity,
      unitPrice: menu.price,
      notes: item.notes,
    };
  });

  const subtotal = orderItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  const portalUserId = await ensurePortalUser(link.business.id);
  let customerId: string | null = null;
  if (input.customer && (input.customer.name || input.customer.phone || input.customer.email)) {
    customerId = await findOrCreateCustomer(link.business.id, input.customer, portalUserId);
  }

  const data: P.OrderCreateInput = {
    business: { connect: { id: link.business.id } },
    branch: { connect: { id: resource.branchId } },
    orderNumber: await nextOrderNumber(link.business.id),
    type: "DINE_IN",
    resource: { connect: { id: resource.id } },
    customer: customerId ? { connect: { id: customerId } } : undefined,
    server: { connect: { id: portalUserId } },
    subtotal,
    tax: 0,
    discount: 0,
    total: subtotal,
    note: `Placed via QR ordering at ${resource.name}`,
    items: { create: orderItems },
  };

  let order;
  try {
    order = await prisma.order.create({
      data,
      select: { id: true, orderNumber: true, status: true, subtotal: true, tax: true, discount: true, total: true, paymentStatus: true },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && String((error as { code: string }).code) === "P2002") {
      data.orderNumber = await nextOrderNumber(link.business.id);
      order = await prisma.order.create({
        data,
        select: { id: true, orderNumber: true, status: true, subtotal: true, tax: true, discount: true, total: true, paymentStatus: true },
      });
    } else {
      throw error;
    }
  }

  await prisma.resource
    .updateMany({
      where: { id: resource.id, status: { in: ["AVAILABLE", "RESERVED"] } },
      data: { status: "OCCUPIED" },
    })
    .catch(() => undefined);

  await makeAudit({ businessId: link.business.id, userId: portalUserId }, ip)(
    "portal.order_created",
    "order",
    order.id,
    { orderNumber: order.orderNumber, total: order.total, source: "QR" },
  );
  await notifyBusiness({
    businessId: link.business.id,
    type: "order.created",
    title: `New QR order ${order.orderNumber}`,
    body: `${resource.name} · ${order.total}`,
    data: { to: "/orders", orderId: order.id },
  });

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    subtotal: order.subtotal,
    tax: order.tax,
    discount: order.discount,
    total: order.total,
    paymentStatus: order.paymentStatus,
  };
}
