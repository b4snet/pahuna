import { Prisma } from "@prisma/client";
import type { InvoiceStatus, PaymentMethod, PaymentStatus } from "@prisma/client";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

type Tx = Prisma.TransactionClient;

// ------------------------------------------------------------------ helpers

function paymentInclude() {
  return {
    booking: { select: { id: true, bookingNumber: true, type: true, totalAmount: true } },
    order: { select: { id: true, orderNumber: true, total: true } },
    customer: { select: { id: true, name: true, phone: true } },
    receiver: { select: { id: true, name: true } },
  } satisfies Prisma.PaymentInclude;
}

function asPaymentRecord(payment: Prisma.PaymentGetPayload<{ include: ReturnType<typeof paymentInclude> }>) {
  return {
    id: payment.id,
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    reference: payment.reference,
    note: payment.note,
    receivedAt: payment.receivedAt?.toISOString() ?? null,
    createdAt: payment.createdAt.toISOString(),
    kind: (payment.bookingId ? "BOOKING" : "ORDER") as "BOOKING" | "ORDER",
    booking: payment.booking,
    order: payment.order,
    customer: payment.customer,
    receiver: payment.receiver,
  };
}

function invoiceInclude() {
  return {
    booking: {
      select: {
        id: true,
        bookingNumber: true,
        type: true,
        totalAmount: true,
        customer: { select: { id: true, name: true, phone: true } },
      },
    },
  } satisfies Prisma.InvoiceInclude;
}

function asInvoice(invoice: Prisma.InvoiceGetPayload<{ include: ReturnType<typeof invoiceInclude> }>) {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    amount: invoice.amount,
    paidAmount: invoice.paidAmount,
    status: invoice.status,
    issuedAt: invoice.issuedAt?.toISOString() ?? null,
    dueAt: invoice.dueAt?.toISOString() ?? null,
    cancelledAt: invoice.cancelledAt?.toISOString() ?? null,
    createdAt: invoice.createdAt.toISOString(),
    updatedAt: invoice.updatedAt.toISOString(),
    booking: invoice.booking
      ? {
          id: invoice.booking.id,
          bookingNumber: invoice.booking.bookingNumber,
          type: invoice.booking.type,
          totalAmount: invoice.booking.totalAmount,
        }
      : null,
    customer: invoice.booking?.customer ?? null,
  };
}

async function paidSum(client: Tx | typeof prisma, filter: { bookingId?: string; orderId?: string }) {
  const row = await client.payment.aggregate({
    where: { status: "SUCCESS", ...filter },
    _sum: { amount: true },
  });
  return row._sum.amount ?? 0;
}

export function derivePaymentStatus(total: number, paid: number, hasRefund: boolean): PaymentStatus {
  if (paid >= total) return "PAID";
  if (paid > 0) return "PARTIAL";
  return hasRefund ? "REFUNDED" : "UNPAID";
}

async function syncInvoiceForBooking(client: Tx, bookingId: string) {
  const invoices = await client.invoice.findMany({
    where: { bookingId, status: { in: ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"] } },
  });
  if (invoices.length === 0) return;
  const paid = await paidSum(client, { bookingId });
  for (const invoice of invoices) {
    let status: InvoiceStatus = invoice.status;
    if (invoice.status !== "DRAFT") {
      status =
        paid >= invoice.amount
          ? "PAID"
          : paid > 0
            ? "PARTIALLY_PAID"
            : invoice.issuedAt && invoice.dueAt && invoice.dueAt < new Date()
              ? "OVERDUE"
              : "ISSUED";
    }
    await client.invoice.update({ where: { id: invoice.id }, data: { paidAmount: paid, status } });
  }
}

export async function syncPaymentStatus(client: Tx, target: { bookingId?: string; orderId?: string; total: number }) {
  const paid = await paidSum(client, { bookingId: target.bookingId, orderId: target.orderId });
  const refunded = await client.payment.count({
    where: { status: "REFUNDED", ...(target.bookingId ? { bookingId: target.bookingId } : { orderId: target.orderId }) },
  });
  const status = derivePaymentStatus(target.total, paid, refunded > 0);
  if (target.bookingId) {
    await client.booking.update({ where: { id: target.bookingId }, data: { paymentStatus: status } });
    await syncInvoiceForBooking(client, target.bookingId);
  } else if (target.orderId) {
    await client.order.update({ where: { id: target.orderId }, data: { paymentStatus: status } });
  }
  return status;
}

async function nextInvoiceNumber(businessId: string, client: Tx | typeof prisma): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const last = await client.invoice.findFirst({
    where: { businessId, invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });
  const seq = last ? Number(last.invoiceNumber.split("-").pop()) + 1 : 1;
  return `${prefix}${String(seq).padStart(6, "0")}`;
}

// ------------------------------------------------------------------ payments

export async function listPayments(auth: AuthContextInput, query: {
  kind?: string;
  bookingId?: string;
  orderId?: string;
  customerId?: string;
  method?: string;
  status?: string;
  from?: Date;
  to?: Date;
  search?: string;
  limit?: number;
}) {
  const where: Prisma.PaymentWhereInput = { businessId: auth.businessId };
  if (query.bookingId) where.bookingId = query.bookingId;
  if (query.orderId) where.orderId = query.orderId;
  if (query.customerId) where.customerId = query.customerId;
  if (query.method) where.method = query.method as PaymentMethod;
  if (query.status) where.status = query.status as Prisma.PaymentWhereInput["status"];
  if (query.kind === "BOOKING") where.bookingId = { not: null };
  if (query.kind === "ORDER") where.orderId = { not: null };
  if (query.from || query.to) {
    where.receivedAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }
  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { booking: { bookingNumber: { contains: search, mode: "insensitive" } } },
      { order: { orderNumber: { contains: search, mode: "insensitive" } } },
      { customer: { name: { contains: search, mode: "insensitive" } } },
      { reference: { contains: search, mode: "insensitive" } },
    ];
  }

  const payments = await prisma.payment.findMany({
    where,
    include: paymentInclude(),
    orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return payments.map(asPaymentRecord);
}

export async function getPayment(auth: AuthContextInput, paymentId: string) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, businessId: auth.businessId },
    include: paymentInclude(),
  });
  if (!payment) {
    throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found");
  }
  return asPaymentRecord(payment);
}

export async function recordBookingPayment(
  auth: AuthContextInput,
  input: { bookingId: string; amount: number; method: string; reference?: string | null; note?: string | null },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, businessId: auth.businessId },
    select: { id: true, bookingNumber: true, totalAmount: true, customerId: true },
  });
  if (!booking) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }
  if (booking.totalAmount <= 0) {
    throw new HttpError(400, "ZERO_TOTAL", "This booking has no amount due");
  }

  let paymentId = "";
  await prisma.$transaction(async (tx) => {
    const paid = await paidSum(tx, { bookingId: booking.id });
    const remaining = booking.totalAmount - paid;
    if (input.amount > remaining) {
      throw new HttpError(400, "OVERPAY", "Payment exceeds the outstanding amount", {
        total: booking.totalAmount,
        paid,
      });
    }

    const payment = await tx.payment.create({
      data: {
        businessId: auth.businessId,
        bookingId: booking.id,
        customerId: booking.customerId,
        amount: input.amount,
        method: input.method as PaymentMethod,
        status: "SUCCESS",
        reference: input.reference,
        note: input.note,
        receivedBy: auth.userId,
        receivedAt: new Date(),
      },
    });
    paymentId = payment.id;
    await syncPaymentStatus(tx, { bookingId: booking.id, total: booking.totalAmount });
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "finance.payment_recorded",
    "payment",
    paymentId,
    { bookingNumber: booking.bookingNumber, amount: input.amount, method: input.method },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "booking.payment_recorded",
    title: `Payment for ${booking.bookingNumber}`,
    body: `${input.amount} via ${input.method}`,
    data: { to: "/finance", bookingId: booking.id },
  });

  return getPayment(auth, paymentId);
}

export async function refundPayment(
  auth: AuthContextInput,
  paymentId: string,
  input: { reason?: string | null },
  ip: string | null,
) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, businessId: auth.businessId },
    select: { id: true, amount: true, method: true, status: true, note: true, bookingId: true, orderId: true },
  });
  if (!payment) {
    throw new HttpError(404, "PAYMENT_NOT_FOUND", "Payment not found");
  }
  if (payment.status === "REFUNDED") {
    throw new HttpError(409, "ALREADY_REFUNDED", "This payment has already been refunded");
  }
  if (payment.status !== "SUCCESS") {
    throw new HttpError(409, "INVALID_STATE", "Only successful payments can be refunded");
  }

  await prisma.$transaction(async (tx) => {
    const note = input.reason ? [payment.note, `Refund: ${input.reason}`].filter(Boolean).join(" · ") : payment.note;
    await tx.payment.update({ where: { id: payment.id }, data: { status: "REFUNDED", note } });
    if (payment.bookingId) {
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: payment.bookingId },
        select: { totalAmount: true },
      });
      await syncPaymentStatus(tx, { bookingId: payment.bookingId, total: booking.totalAmount });
    } else if (payment.orderId) {
      const order = await tx.order.findUniqueOrThrow({ where: { id: payment.orderId }, select: { total: true } });
      await syncPaymentStatus(tx, { orderId: payment.orderId, total: order.total });
    }
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "finance.payment_refunded",
    "payment",
    payment.id,
    { amount: payment.amount, method: payment.method, reason: input.reason },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "payment.refunded",
    title: `Payment refunded`,
    body: `${payment.amount} refunded${input.reason ? ` (${input.reason})` : ""}`,
    data: { to: "/finance" },
  });

  return getPayment(auth, payment.id);
}

// ------------------------------------------------------------------ invoices

export async function listInvoices(auth: AuthContextInput, query: {
  status?: string;
  bookingId?: string;
  customerId?: string;
  from?: Date;
  to?: Date;
  search?: string;
  limit?: number;
}) {
  const where: Prisma.InvoiceWhereInput = { businessId: auth.businessId };
  if (query.status) where.status = query.status as InvoiceStatus;
  if (query.bookingId) where.bookingId = query.bookingId;
  if (query.customerId) where.booking = { customerId: query.customerId };
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }
  const search = query.search?.trim();
  if (search) {
    where.OR = [
      { invoiceNumber: { contains: search, mode: "insensitive" } },
      { booking: { bookingNumber: { contains: search, mode: "insensitive" } } },
    ];
  }

  const invoices = await prisma.invoice.findMany({
    where,
    include: invoiceInclude(),
    orderBy: [{ createdAt: "desc" }],
    take: Math.min(Math.max(query.limit ?? 50, 1), 200),
  });
  return invoices.map(asInvoice);
}

export async function getInvoice(auth: AuthContextInput, invoiceId: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: auth.businessId },
    include: invoiceInclude(),
  });
  if (!invoice) {
    throw new HttpError(404, "INVOICE_NOT_FOUND", "Invoice not found");
  }
  return asInvoice(invoice);
}

export async function createInvoice(
  auth: AuthContextInput,
  input: { bookingId: string; dueDays: number },
  ip: string | null,
) {
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, businessId: auth.businessId },
    select: { id: true, bookingNumber: true, totalAmount: true },
  });
  if (!booking) {
    throw new HttpError(404, "BOOKING_NOT_FOUND", "Booking not found");
  }
  if (booking.totalAmount <= 0) {
    throw new HttpError(400, "ZERO_TOTAL", "This booking has no amount to invoice");
  }
  const existing = await prisma.invoice.findFirst({
    where: { bookingId: booking.id, status: { in: ["DRAFT", "ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE"] } },
    select: { id: true, invoiceNumber: true },
  });
  if (existing) {
    throw new HttpError(409, "INVOICE_EXISTS", `This booking already has an active invoice (${existing.invoiceNumber})`);
  }

  let createdId = "";
  try {
    await prisma.$transaction(async (tx) => {
      const invoiceNumber = await nextInvoiceNumber(auth.businessId, tx);
      const paid = await paidSum(tx, { bookingId: booking.id });
      const dueAt = new Date(Date.now() + input.dueDays * 24 * 60 * 60 * 1000);
      const invoice = await tx.invoice.create({
        data: {
          businessId: auth.businessId,
          bookingId: booking.id,
          invoiceNumber,
          amount: booking.totalAmount,
          paidAmount: paid,
          dueAt,
        },
      });
      createdId = invoice.id;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return createInvoice(auth, input, ip);
    }
    throw error;
  }

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "finance.invoice_created",
    "invoice",
    createdId,
    { bookingNumber: booking.bookingNumber, amount: booking.totalAmount, dueDays: input.dueDays },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "invoice.created",
    title: "Invoice created",
    body: `An invoice was created for ${booking.bookingNumber}.`,
    data: { to: "/finance", bookingId: booking.id },
  });

  return getInvoice(auth, createdId);
}

export async function setInvoiceStatus(
  auth: AuthContextInput,
  invoiceId: string,
  input: { status: "ISSUED" | "CANCELLED" },
  ip: string | null,
) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: auth.businessId },
    select: { id: true, invoiceNumber: true, status: true, amount: true, paidAmount: true, issuedAt: true, dueAt: true },
  });
  if (!invoice) {
    throw new HttpError(404, "INVOICE_NOT_FOUND", "Invoice not found");
  }

  if (input.status === "CANCELLED") {
    if (invoice.status === "CANCELLED") {
      throw new HttpError(409, "ALREADY_CANCELLED", "This invoice is already cancelled");
    }
    if (invoice.status === "PAID") {
      throw new HttpError(409, "INVOICE_PAID", "A fully paid invoice cannot be cancelled");
    }
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
      "finance.invoice_cancelled",
      "invoice",
      invoice.id,
      { invoiceNumber: invoice.invoiceNumber },
    );
    await notifyBusiness({
      businessId: auth.businessId,
      type: "invoice.cancelled",
      title: "Invoice cancelled",
      body: `${invoice.invoiceNumber} was cancelled.`,
      data: { to: "/finance" },
    });
    return getInvoice(auth, invoice.id);
  }

  if (invoice.status === "CANCELLED") {
    throw new HttpError(409, "INVOICE_CANCELLED", "A cancelled invoice cannot be re-issued");
  }
  if (invoice.status === "PAID") {
    throw new HttpError(409, "INVOICE_PAID", "This invoice is already fully paid");
  }
  const derived: InvoiceStatus =
    invoice.paidAmount >= invoice.amount
      ? "PAID"
      : invoice.paidAmount > 0
        ? "PARTIALLY_PAID"
        : invoice.dueAt && invoice.dueAt < new Date()
          ? "OVERDUE"
          : "ISSUED";
  await prisma.invoice.update({
    where: { id: invoice.id },
    data: { status: derived, issuedAt: invoice.issuedAt ?? new Date() },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "finance.invoice_issued",
    "invoice",
    invoice.id,
    { invoiceNumber: invoice.invoiceNumber, status: derived },
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "invoice.issued",
    title: "Invoice issued",
    body: `${invoice.invoiceNumber} was issued (${derived}).`,
    data: { to: "/finance" },
  });
  return getInvoice(auth, invoice.id);
}

export async function deleteInvoice(auth: AuthContextInput, invoiceId: string, ip: string | null) {
  const invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, businessId: auth.businessId },
    select: { id: true, invoiceNumber: true, status: true },
  });
  if (!invoice) {
    throw new HttpError(404, "INVOICE_NOT_FOUND", "Invoice not found");
  }
  if (invoice.status !== "DRAFT") {
    throw new HttpError(409, "INVOICE_NOT_DRAFT", "Only draft invoices can be deleted");
  }
  await prisma.invoice.delete({ where: { id: invoice.id } });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "finance.invoice_deleted",
    "invoice",
    invoice.id,
    { invoiceNumber: invoice.invoiceNumber },
  );
  return { ok: true };
}

// ------------------------------------------------------------------ summary

export async function financeSummary(auth: AuthContextInput, opts?: { branchId?: string }) {
  const branchId = opts?.branchId;
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const paymentBranch = branchId
    ? { OR: [{ booking: { branchId } }, { order: { branchId } }] }
    : undefined;

  const collected = await prisma.payment.aggregate({
    where: { businessId: auth.businessId, status: "SUCCESS", ...(paymentBranch ?? {}) },
    _sum: { amount: true },
  });
  const todayCollected = await prisma.payment.aggregate({
    where: {
      businessId: auth.businessId,
      status: "SUCCESS",
      receivedAt: { gte: startOfDay },
      ...(paymentBranch ?? {}),
    },
    _sum: { amount: true },
  });
  const refunded = await prisma.payment.aggregate({
    where: { businessId: auth.businessId, status: "REFUNDED", ...(paymentBranch ?? {}) },
    _sum: { amount: true },
  });
  const deposits = await prisma.booking.aggregate({
    where: {
      businessId: auth.businessId,
      status: { notIn: ["CANCELLED", "REJECTED"] },
      ...(branchId ? { branchId } : {}),
    },
    _sum: { depositAmount: true },
  });

  const bookingRows = await prisma.$queryRaw<{ totalAmount: number; paid: number }[]>(Prisma.sql`
    SELECT b."totalAmount", COALESCE(p.paid, 0) AS paid
    FROM "booking" b
    LEFT JOIN (
      SELECT "bookingId", SUM("amount") AS paid
      FROM "payment"
      WHERE "status" = 'SUCCESS'
      GROUP BY "bookingId"
    ) p ON p."bookingId" = b."id"
    WHERE b."businessId" = ${auth.businessId} AND b."status" NOT IN ('CANCELLED', 'REJECTED')
    ${branchId ? Prisma.sql`AND b."branchId" = ${branchId}` : Prisma.empty}
  `);
  const orderRows = await prisma.$queryRaw<{ total: number; paid: number }[]>(Prisma.sql`
    SELECT o."total", COALESCE(p.paid, 0) AS paid
    FROM "order" o
    LEFT JOIN (
      SELECT "orderId", SUM("amount") AS paid
      FROM "payment"
      WHERE "status" = 'SUCCESS'
      GROUP BY "orderId"
    ) p ON p."orderId" = o."id"
    WHERE o."businessId" = ${auth.businessId} AND o."status" <> 'CANCELLED'
    ${branchId ? Prisma.sql`AND o."branchId" = ${branchId}` : Prisma.empty}
  `);

  const outstanding =
    bookingRows.reduce((sum, row) => sum + Math.max(0, row.totalAmount - Number(row.paid)), 0) +
    orderRows.reduce((sum, row) => sum + Math.max(0, row.total - Number(row.paid)), 0);

  return {
    collected: collected._sum.amount ?? 0,
    todayCollected: todayCollected._sum.amount ?? 0,
    refunded: refunded._sum.amount ?? 0,
    outstanding,
    deposits: deposits._sum.depositAmount ?? 0,
  };
}
