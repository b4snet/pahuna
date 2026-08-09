import type { BookingStatus, Order, OrderItemStatus, OrderStatus, PaymentMethod, Prisma, ResourceStatus } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

const OPEN_STATUSES: OrderStatus[] = ["OPEN", "PREPARING", "READY", "SERVED"];
const ITEM_STATUSABLE_ORDER_STATUSES: OrderStatus[] = ["OPEN", "PREPARING", "READY", "SERVED"];

interface OrderItemInput {
  menuItemId?: string | null;
  name: string;
  quantity?: number;
  unitPrice: number;
  notes?: string | null;
}

// ------------------------------------------------------------------ helpers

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

function orderNumberSuffixError(code: string) {
  return code === "P2002";
}

function orderInclude() {
  return {
    customer: { select: { id: true, name: true, phone: true } },
    branch: { select: { id: true, name: true } },
    resource: { select: { id: true, name: true, type: true } },
    server: { select: { id: true, name: true } },
    items: { orderBy: { createdAt: "asc" } },
    payments: { orderBy: { createdAt: "asc" } },
  } satisfies Prisma.OrderInclude;
}

function serializeOrder(order: Prisma.OrderGetPayload<{ include: ReturnType<typeof orderInclude> }>) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    type: order.type,
    status: order.status,
    subtotal: order.subtotal,
    tax: order.tax,
    discount: order.discount,
    total: order.total,
    paymentStatus: order.paymentStatus,
    note: order.note,
    createdAt: order.createdAt.toISOString(),
    customer: order.customer,
    branch: order.branch,
    resource: order.resource,
    server: order.server,
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      notes: item.notes,
      status: item.status,
    })),
    payments: order.payments.map((payment) => ({
      id: payment.id,
      amount: payment.amount,
      method: payment.method,
      status: payment.status,
      reference: payment.reference,
      note: payment.note,
      receivedAt: payment.receivedAt?.toISOString() ?? null,
      createdAt: payment.createdAt.toISOString(),
    })),
  };
}

function computeTotals(items: OrderItemInput[], discount: number) {
  const subtotal = items.reduce((sum, item) => sum + (item.quantity ?? 1) * item.unitPrice, 0);
  const safeDiscount = Math.min(Math.max(discount, 0), subtotal);
  return { subtotal, tax: 0, discount: safeDiscount, total: subtotal - safeDiscount };
}

async function assertBranch(auth: AuthContextInput, branchId: string) {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, businessId: auth.businessId },
    select: { id: true },
  });
  if (!branch) {
    throw new HttpError(400, "INVALID_BRANCH", "The selected branch does not exist in this business");
  }
}

async function assertCustomer(auth: AuthContextInput, customerId?: string | null) {
  if (!customerId) return;
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId: auth.businessId },
    select: { id: true },
  });
  if (!customer) {
    throw new HttpError(400, "INVALID_CUSTOMER", "The selected customer does not exist in this business");
  }
}

async function assertResource(auth: AuthContextInput, resourceId?: string | null) {
  if (!resourceId) return;
  const resource = await prisma.resource.findFirst({
    where: { id: resourceId, businessId: auth.businessId, active: true },
    select: { id: true },
  });
  if (!resource) {
    throw new HttpError(400, "INVALID_RESOURCE", "The selected table does not exist or is inactive");
  }
}

async function assertTableFree(
  businessId: string,
  resourceId: string | null | undefined,
  excludeOrderId?: string,
) {
  if (!resourceId) return;
  const occupying = await prisma.order.findFirst({
    where: {
      businessId,
      resourceId,
      status: { in: OPEN_STATUSES },
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
    },
    select: { orderNumber: true },
  });
  if (occupying) {
    throw new HttpError(409, "TABLE_OCCUPIED", "This table already has an open order", {
      orderNumber: occupying.orderNumber,
    });
  }
}

/**
 * Reconcile a resource's status from active orders AND active bookings:
 * upgrade AVAILABLE when occupied, downgrade back when released. Never
 * overrides maintenance/cleaning/out-of-service.
 */
async function syncTableStatus(resourceId: string) {
  const activeBookingStatuses: BookingStatus[] = ["PENDING", "CONFIRMED", "CHECKED_IN"];
  const [activeOrder, activeBooking] = await Promise.all([
    prisma.order.findFirst({
      where: { resourceId, status: { in: OPEN_STATUSES } },
      select: { id: true },
    }),
    prisma.bookingResource.findFirst({
      where: {
        resourceId,
        status: "CONFIRMED",
        booking: { status: { in: activeBookingStatuses } },
      },
      select: { id: true },
    }),
  ]);

  const resource = await prisma.resource.findUnique({ where: { id: resourceId } });
  if (!resource) return;
  if (["CLEANING", "MAINTENANCE", "OUT_OF_SERVICE"].includes(resource.status)) return;

  const next: ResourceStatus = activeOrder || activeBooking ? "OCCUPIED" : "AVAILABLE";
  if (next !== resource.status) {
    await prisma.resource.update({ where: { id: resourceId }, data: { status: next } });
  }
}

async function syncTableStatuses(resourceIds: Array<string | null | undefined>) {
  for (const id of new Set(resourceIds.filter((id): id is string => Boolean(id)))) {
    await syncTableStatus(id);
  }
}

// ------------------------------------------------------------------ queries

export async function listOrders(
  auth: AuthContextInput,
  query: {
    status?: string;
    type?: string;
    resourceId?: string;
    customerId?: string;
    branchId?: string;
    from?: Date;
    to?: Date;
    search?: string;
    limit?: number;
  },
) {
  const where: Prisma.OrderWhereInput = { businessId: auth.businessId };

  if (query.status) where.status = query.status as OrderStatus;
  if (query.type) where.type = query.type as Order["type"];
  if (query.resourceId) where.resourceId = query.resourceId;
  if (query.customerId) where.customerId = query.customerId;
  if (query.branchId) where.branchId = query.branchId;

  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }

  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { orderNumber: { contains: search, mode: "insensitive" } },
      { customer: { name: { contains: search, mode: "insensitive" } } },
      { customer: { phone: { contains: search, mode: "insensitive" } } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    include: orderInclude(),
    orderBy: [{ createdAt: "desc" }, { orderNumber: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });

  return orders.map(serializeOrder);
}

export async function getOrder(auth: AuthContextInput, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    include: orderInclude(),
  });
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }
  return serializeOrder(order);
}

// ------------------------------------------------------------------ create

export async function createOrder(
  auth: AuthContextInput,
  input: {
    type: string;
    branchId: string;
    resourceId?: string | null;
    customerId?: string | null;
    discount?: number;
    note?: string | null;
    items: OrderItemInput[];
  },
  ip: string | null,
) {
  await assertBranch(auth, input.branchId);
  await assertCustomer(auth, input.customerId);
  await assertResource(auth, input.resourceId);
  await assertTableFree(auth.businessId, input.resourceId);

  const totals = computeTotals(input.items, input.discount ?? 0);
  const items = input.items.map((item) => ({
    menuItemId: item.menuItemId ?? null,
    name: item.name,
    quantity: item.quantity ?? 1,
    unitPrice: item.unitPrice,
    notes: item.notes,
  }));

  const data: Prisma.OrderCreateInput = {
    business: { connect: { id: auth.businessId } },
    branch: { connect: { id: input.branchId } },
    orderNumber: await nextOrderNumber(auth.businessId),
    type: input.type as Order["type"],
    resource: input.resourceId ? { connect: { id: input.resourceId } } : undefined,
    customer: input.customerId ? { connect: { id: input.customerId } } : undefined,
    server: { connect: { id: auth.userId } },
    subtotal: totals.subtotal,
    tax: totals.tax,
    discount: totals.discount,
    total: totals.total,
    note: input.note,
    items: { create: items },
  };

  let order: Prisma.OrderGetPayload<{ include: ReturnType<typeof orderInclude> }>;
  try {
    order = await prisma.order.create({ data, include: orderInclude() });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && orderNumberSuffixError(String((error as { code: string }).code))) {
      data.orderNumber = await nextOrderNumber(auth.businessId);
      order = await prisma.order.create({ data, include: orderInclude() });
    } else {
      throw error;
    }
  }

  await syncTableStatuses([input.resourceId]);

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "orders.order_created",
    "order",
    order.id,
    { orderNumber: order.orderNumber, type: order.type, total: order.total },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "order.created",
    title: `New order ${order.orderNumber}`,
    body: `${order.type} · ${order.customer?.name ?? "Walk-in"} · ${order.total}`,
    data: { to: "/orders", orderId: order.id },
  });

  return serializeOrder(order);
}

// ------------------------------------------------------------------ update

export async function updateOrder(
  auth: AuthContextInput,
  orderId: string,
  input: {
    type?: string;
    resourceId?: string | null;
    customerId?: string | null;
    discount?: number;
    note?: string | null;
    items?: OrderItemInput[];
  },
  ip: string | null,
) {
  const existing = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    include: orderInclude(),
  });
  if (!existing) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }
  if (existing.status === "COMPLETED" || existing.status === "CANCELLED") {
    throw new HttpError(409, "ORDER_LOCKED", "This order is closed and cannot be edited");
  }

  const resourceId = input.resourceId === undefined ? existing.resourceId : input.resourceId;
  const customerId = input.customerId === undefined ? existing.customerId : input.customerId;

  await assertCustomer(auth, customerId);
  await assertResource(auth, resourceId);
  await assertTableFree(auth.businessId, resourceId, orderId);

  const items = input.items === undefined ? existing.items.map((item) => ({
    menuItemId: item.menuItemId,
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    notes: item.notes,
  })) : input.items;
  const totals = computeTotals(items, input.discount ?? existing.discount);

  await prisma.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: orderId },
      data: {
        type: input.type as Order["type"] | undefined,
        resource: resourceId ? { connect: { id: resourceId } } : { disconnect: true },
        customer: customerId ? { connect: { id: customerId } } : { disconnect: true },
        subtotal: totals.subtotal,
        tax: totals.tax,
        discount: totals.discount,
        total: totals.total,
        note: input.note === undefined ? undefined : input.note,
      },
    });

    if (input.items !== undefined) {
      await tx.orderItem.deleteMany({ where: { orderId } });
      await tx.orderItem.createMany({
        data: input.items.map((item) => ({
          orderId,
          menuItemId: item.menuItemId ?? null,
          name: item.name,
          quantity: item.quantity ?? 1,
          unitPrice: item.unitPrice,
          notes: item.notes,
        })),
      });
    }
  });

  await syncTableStatuses([existing.resourceId, resourceId]);

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "orders.order_updated",
    "order",
    orderId,
    { orderNumber: existing.orderNumber, ...input },
  );

  return getOrder(auth, orderId);
}

// ------------------------------------------------------------------ status transitions

const ORDER_STATUS_TRANSITIONS: Record<string, OrderStatus[]> = {
  PREPARING: ["OPEN"],
  READY: ["OPEN", "PREPARING"],
  SERVED: ["PREPARING", "READY"],
  COMPLETED: ["READY", "SERVED"],
  CANCELLED: ["OPEN", "PREPARING", "READY", "SERVED"],
};

const ORDER_ITEM_STATUS_TRANSITIONS: Record<string, string[]> = {
  PREPARING: ["PENDING"],
  READY: ["PENDING", "PREPARING"],
  SERVED: ["READY"],
  CANCELLED: ["PENDING", "PREPARING"],
};

export async function setOrderStatus(
  auth: AuthContextInput,
  orderId: string,
  input: { status: string },
  ip: string | null,
) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    include: orderInclude(),
  });
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }

  const target = input.status as OrderStatus;
  const allowedFrom = ORDER_STATUS_TRANSITIONS[target];
  if (!allowedFrom) {
    throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
  }
  if (!allowedFrom.includes(order.status)) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot move a ${order.status} order to ${target}`);
  }

  const updated = await prisma.order.update({
    where: { id: orderId },
    data: { status: target },
    include: orderInclude(),
  });

  if (target === "COMPLETED" || target === "CANCELLED") {
    await syncTableStatuses([order.resourceId]);
  }

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    `orders.order_${target.toLowerCase()}`,
    "order",
    orderId,
    { orderNumber: order.orderNumber, from: order.status, to: target },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "order.status_updated",
    title: `Order ${order.orderNumber} is now ${target.toLowerCase()}`,
    body: `${order.type} · ${order.total}`,
    data: { to: "/orders", orderId: order.id },
  });

  return serializeOrder(updated);
}

export async function setOrderItemStatus(
  auth: AuthContextInput,
  orderId: string,
  itemId: string,
  input: { status: string },
  ip: string | null,
) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    select: { status: true, orderNumber: true },
  });
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }
  if (!ITEM_STATUSABLE_ORDER_STATUSES.includes(order.status)) {
    throw new HttpError(409, "ORDER_LOCKED", "Item status cannot change for this order");
  }

  const item = await prisma.orderItem.findFirst({ where: { id: itemId, orderId } });
  if (!item) {
    throw new HttpError(404, "ITEM_NOT_FOUND", "Order item not found");
  }

  const allowedFrom = ORDER_ITEM_STATUS_TRANSITIONS[input.status];
  if (!allowedFrom) {
    throw new HttpError(400, "INVALID_STATUS", "That item status change is not supported");
  }
  if (!allowedFrom.includes(item.status)) {
    throw new HttpError(409, "INVALID_TRANSITION", `Cannot move a ${item.status} item to ${input.status}`);
  }

  await prisma.orderItem.update({ where: { id: itemId }, data: { status: input.status as OrderItemStatus } });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    `orders.item_${input.status.toLowerCase()}`,
    "order_item",
    itemId,
    { orderNumber: order.orderNumber, orderId, from: item.status, to: input.status },
  );

  return getOrder(auth, orderId);
}

// ------------------------------------------------------------------ payments

export async function recordOrderPayment(
  auth: AuthContextInput,
  orderId: string,
  input: { amount: number; method: string; reference?: string | null; note?: string | null },
  ip: string | null,
) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    select: { id: true, orderNumber: true, total: true, customerId: true },
  });
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }
  if (order.total === 0) {
    throw new HttpError(400, "ZERO_TOTAL", "This order has no amount due");
  }

  await prisma.$transaction(async (tx) => {
    const alreadyPaid = await tx.payment.aggregate({
      where: { orderId: order.id, status: "SUCCESS" },
      _sum: { amount: true },
    });
    const remaining = order.total - (alreadyPaid._sum.amount ?? 0);
    if (input.amount > remaining) {
      throw new HttpError(400, "OVERPAY", "Payment exceeds the outstanding amount", {
        total: order.total,
        paid: alreadyPaid._sum.amount ?? 0,
      });
    }

    await tx.payment.create({
      data: {
        businessId: auth.businessId,
        orderId: order.id,
        customerId: order.customerId,
        amount: input.amount,
        method: input.method as PaymentMethod,
        status: "SUCCESS",
        reference: input.reference,
        note: input.note,
        receivedBy: auth.userId,
        receivedAt: new Date(),
      },
    });

    const paid = await tx.payment.aggregate({
      where: { orderId: order.id, status: "SUCCESS" },
      _sum: { amount: true },
    });
    const totalPaid = paid._sum.amount ?? 0;
    const paymentStatus = totalPaid >= order.total ? "PAID" : totalPaid > 0 ? "PARTIAL" : "UNPAID";
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus } });
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "orders.payment_recorded",
    "order",
    order.id,
    { orderNumber: order.orderNumber, amount: input.amount, method: input.method },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "order.payment_recorded",
    title: `Payment for ${order.orderNumber}`,
    body: `${input.amount} via ${input.method}`,
    data: { to: "/orders", orderId: order.id },
  });

  return getOrder(auth, orderId);
}

// ------------------------------------------------------------------ delete

export async function deleteOrder(auth: AuthContextInput, orderId: string, ip: string | null) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, businessId: auth.businessId },
    select: { resourceId: true, _count: { select: { payments: true } } },
  });
  if (!order) {
    throw new HttpError(404, "ORDER_NOT_FOUND", "Order not found");
  }
  if (order._count.payments > 0) {
    throw new HttpError(409, "ORDER_HAS_PAYMENTS", "This order has payments and cannot be deleted");
  }

  await prisma.order.delete({ where: { id: orderId } });
  await syncTableStatuses([order.resourceId]);

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "orders.order_deleted",
    "order",
    orderId,
    {},
  );

  return { ok: true };
}
