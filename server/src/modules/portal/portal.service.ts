import { randomBytes } from "node:crypto";
import type { PortalLink, Prisma } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { config } from "../../config/env.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

export const PORTAL_ORIGIN = config.CLIENT_ORIGIN.replace(/\/$/, "");

export function generateToken(): string {
  return randomBytes(24).toString("base64url");
}

export interface PortalConfigFlags {
  publicBookingEnabled: boolean;
  qrOrderingEnabled: boolean;
}

export function readPortalConfig(raw: unknown): PortalConfigFlags {
  const flags: PortalConfigFlags = { publicBookingEnabled: false, qrOrderingEnabled: false };
  if (raw && typeof raw === "object" && "portal" in raw) {
    const portal = (raw as { portal?: Partial<PortalConfigFlags> }).portal ?? {};
    if (typeof portal.publicBookingEnabled === "boolean") flags.publicBookingEnabled = portal.publicBookingEnabled;
    if (typeof portal.qrOrderingEnabled === "boolean") flags.qrOrderingEnabled = portal.qrOrderingEnabled;
  }
  return flags;
}

/**
 * Every customer-initiated action that writes staff-facing records (booking
 * createdBy, payment receivedBy, order server) needs a User. The portal uses a
 * single per-business system user that has no password and no session.
 */
export async function ensurePortalUser(businessId: string): Promise<string> {
  const email = `portal-${businessId}@system.pahuna.app`;
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) return existing.id;
  const user = await prisma.user.create({
    data: {
      name: "PAHUNA Portal",
      email,
      passwordHash: randomBytes(32).toString("hex"),
      active: true,
    },
  });
  return user.id;
}

export async function findOrCreateCustomer(
  businessId: string,
  input: { name?: string; phone?: string; email?: string },
  portalUserId: string,
) {
  const phone = input.phone?.trim();
  const email = input.email?.trim();
  const name = input.name?.trim();

  if (phone) {
    const existing = await prisma.customer.findFirst({
      where: { businessId, phone },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return existing.id;
  }
  if (!phone && email) {
    const existing = await prisma.customer.findFirst({
      where: { businessId, email },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    if (existing) return existing.id;
  }

  const customer = await prisma.customer.create({
    data: {
      businessId,
      name: name || phone || email || "Guest",
      phone: phone || undefined,
      email: email || undefined,
      isGuest: true,
      tags: [],
    },
  });
  await makeAudit({ businessId, userId: portalUserId }, null)(
    "portal.customer_created",
    "customer",
    customer.id,
    { source: "portal" },
  );
  return customer.id;
}

function linkInclude() {
  return {
    booking: { select: { id: true, bookingNumber: true } },
    resource: { select: { id: true, name: true, type: true } },
  } satisfies Prisma.PortalLinkInclude;
}

export function serializeLink(link: Prisma.PortalLinkGetPayload<{ include: ReturnType<typeof linkInclude> }>) {
  const url =
    link.kind === "TABLE"
      ? `${PORTAL_ORIGIN}/table/${link.token}`
      : `${PORTAL_ORIGIN}/pay/${link.token}`;
  return {
    id: link.id,
    kind: link.kind,
    status: link.status,
    token: link.token,
    label: link.label,
    amountType: link.amountType,
    amount: link.amount,
    expiresAt: link.expiresAt?.toISOString() ?? null,
    usedAt: link.usedAt?.toISOString() ?? null,
    createdAt: link.createdAt.toISOString(),
    url,
    booking: link.booking,
    resource: link.resource,
  };
}

export async function getPortalSettings(auth: AuthContextInput) {
  const business = await prisma.business.findUnique({
    where: { id: auth.businessId },
    select: { publicEnabled: true, config: true },
  });
  if (!business) throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business not found");
  return {
    publicEnabled: business.publicEnabled,
    ...readPortalConfig(business.config),
  };
}

export async function updatePortalSettings(
  auth: AuthContextInput,
  input: { publicEnabled?: boolean; publicBookingEnabled?: boolean; qrOrderingEnabled?: boolean },
  ip: string | null,
) {
  const business = await prisma.business.findUnique({
    where: { id: auth.businessId },
    select: { config: true, publicEnabled: true },
  });
  if (!business) throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business not found");

  const current = readPortalConfig(business.config);
  const nextConfig = {
    ...(business.config as object | undefined),
    portal: {
      publicBookingEnabled: input.publicBookingEnabled ?? current.publicBookingEnabled,
      qrOrderingEnabled: input.qrOrderingEnabled ?? current.qrOrderingEnabled,
    },
  };

  const updated = await prisma.business.update({
    where: { id: auth.businessId },
    data: {
      publicEnabled: input.publicEnabled ?? business.publicEnabled,
      config: nextConfig,
    },
    select: { publicEnabled: true, config: true },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "portal.settings_updated",
    "business",
    auth.businessId,
    input,
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "portal.settings_updated",
    title: "Customer portal settings updated",
    body: "Your customer portal configuration changed.",
    data: { to: "/channels" },
  });

  return {
    publicEnabled: updated.publicEnabled,
    ...readPortalConfig(updated.config),
  };
}

export async function createPaymentLink(
  auth: AuthContextInput,
  input: { bookingId: string; amountType: "DEPOSIT" | "REMAINING" | "TOTAL"; label?: string; expiresInDays: number },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, businessId: auth.businessId },
    select: { id: true, bookingNumber: true, status: true, totalAmount: true, depositAmount: true },
  });
  if (!booking) throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  if (booking.status === "CANCELLED" || booking.status === "REJECTED" || booking.status === "COMPLETED") {
    throw new HttpError(409, "BOOKING_LOCKED", "This booking is closed and cannot accept payments");
  }
  if (booking.totalAmount <= 0) {
    throw new HttpError(400, "ZERO_TOTAL", "This booking has no amount due");
  }

  const link = await prisma.portalLink.create({
    data: {
      businessId: auth.businessId,
      kind: "PAYMENT",
      status: "ACTIVE",
      token: generateToken(),
      label: input.label,
      amountType: input.amountType,
      amount:
        input.amountType === "DEPOSIT"
          ? booking.depositAmount
          : input.amountType === "TOTAL"
            ? booking.totalAmount
            : null,
      bookingId: booking.id,
      expiresAt: new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000),
    },
    include: linkInclude(),
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "portal.payment_link_created",
    "portal_link",
    link.id,
    { bookingNumber: booking.bookingNumber, amountType: input.amountType },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "portal.link_created",
    title: "Payment link created",
    body: `Payment link for ${booking.bookingNumber} (${input.amountType}).`,
    data: { to: "/channels" },
  });

  return serializeLink(link);
}

export async function createTableLink(
  auth: AuthContextInput,
  input: { resourceId: string; label?: string; expiresInDays: number },
  ip: string | null,
) {
  const resource = await prisma.resource.findFirst({
    where: { id: input.resourceId, businessId: auth.businessId },
    select: { id: true, name: true, type: true },
  });
  if (!resource) throw new HttpError(404, "RESOURCE_NOT_FOUND", "Resource not found");
  if (resource.type !== "TABLE") {
    throw new HttpError(400, "INVALID_RESOURCE", "QR ordering links can only be created for tables");
  }

  const link = await prisma.portalLink.create({
    data: {
      businessId: auth.businessId,
      kind: "TABLE",
      status: "ACTIVE",
      token: generateToken(),
      label: input.label,
      resourceId: resource.id,
      expiresAt: new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000),
    },
    include: linkInclude(),
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "portal.table_link_created",
    "portal_link",
    link.id,
    { resourceName: resource.name },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "portal.link_created",
    title: "QR ordering link created",
    body: `QR link for ${resource.name}.`,
    data: { to: "/channels" },
  });

  return serializeLink(link);
}

export async function listPortalLinks(
  auth: AuthContextInput,
  query: { kind?: string; status?: string; bookingId?: string; limit?: number },
) {
  const where: Prisma.PortalLinkWhereInput = { businessId: auth.businessId };
  if (query.kind) where.kind = query.kind as PortalLink["kind"];
  if (query.status) where.status = query.status as PortalLink["status"];
  if (query.bookingId) where.bookingId = query.bookingId;

  const links = await prisma.portalLink.findMany({
    where,
    include: linkInclude(),
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return links.map(serializeLink);
}

export async function revokePortalLink(auth: AuthContextInput, linkId: string, ip: string | null) {
  const link = await prisma.portalLink.findFirst({
    where: { id: linkId, businessId: auth.businessId },
  });
  if (!link) throw new HttpError(404, "LINK_NOT_FOUND", "Link not found");
  if (link.status === "CANCELLED") throw new HttpError(409, "ALREADY_CANCELLED", "This link is already revoked");

  const updated = await prisma.portalLink.update({
    where: { id: link.id },
    data: { status: "CANCELLED" },
    include: linkInclude(),
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "portal.link_revoked",
    "portal_link",
    link.id,
    { kind: link.kind },
  );
  return serializeLink(updated);
}
