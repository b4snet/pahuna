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

export async function listCustomers(
  auth: AuthContextInput,
  query: { search?: string; limit?: number },
) {
  const search = query.search?.trim();
  const where: Prisma.CustomerWhereInput = { businessId: auth.businessId };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  const customers = await prisma.customer.findMany({
    where,
    include: { _count: { select: { bookings: true, payments: true } } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(query.limit ?? 50, 1), 100),
  });

  return customers.map(({ _count, ...customer }) => ({
    ...customer,
    bookingCount: _count.bookings,
    paymentCount: _count.payments,
  }));
}

export async function createCustomer(
  auth: AuthContextInput,
  input: { name: string; phone?: string; email?: string; address?: string; tags?: string[] },
  ip: string | null,
) {
  const customer = await prisma.customer.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      phone: input.phone,
      email: input.email,
      address: input.address,
      tags: input.tags ?? [],
    },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "customer.created",
    "customer",
    customer.id,
    input,
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "customer.created",
    title: "New customer added",
    body: `${customer.name} was added to your customers.`,
    data: { to: "/customers" },
  });

  return customer;
}

export async function getCustomer(auth: AuthContextInput, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, businessId: auth.businessId },
    include: {
      customerNotes: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      },
      _count: { select: { bookings: true, payments: true } },
    },
  });
  if (!customer) {
    throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
  }

  const { _count, customerNotes, ...rest } = customer;
  return {
    ...rest,
    notes: customerNotes.map((note) => ({
      id: note.id,
      note: note.note,
      createdAt: note.createdAt.toISOString(),
      user: note.user,
    })),
    bookings: _count.bookings,
    payments: _count.payments,
  };
}

export async function updateCustomer(
  auth: AuthContextInput,
  customerId: string,
  input: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    tags?: string[];
    active?: boolean;
  },
  ip: string | null,
) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
  }

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.email !== undefined) data.email = input.email;
  if (input.address !== undefined) data.address = input.address;
  if (input.tags !== undefined) data.tags = input.tags;
  if (input.active !== undefined) data.active = input.active;

  const customer = await prisma.customer.update({ where: { id: customerId }, data });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "customer.updated",
    "customer",
    customerId,
    input,
  );
  return customer;
}

export async function addCustomerNote(
  auth: AuthContextInput,
  customerId: string,
  input: { note: string },
  ip: string | null,
) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
  }

  const note = await prisma.customerNote.create({
    data: { customerId, userId: auth.userId, note: input.note },
    include: { user: { select: { id: true, name: true } } },
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "customer.note_added",
    "customer",
    customerId,
    { noteId: note.id },
  );

  return { id: note.id, note: note.note, createdAt: note.createdAt.toISOString(), user: note.user };
}
