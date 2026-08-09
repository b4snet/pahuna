import type { OnboardingInput } from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import { makeAudit } from "../../utils/audit.js";
import { notifyBusiness } from "../../utils/notify.js";

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

export async function getBusiness(auth: AuthContextInput) {
  const business = await prisma.business.findUnique({
    where: { id: auth.businessId },
    include: { branches: { orderBy: { createdAt: "asc" } } },
  });
  if (!business) {
    throw new HttpError(404, "BUSINESS_NOT_FOUND", "Business not found");
  }
  return business;
}

export async function completeOnboarding(auth: AuthContextInput, input: OnboardingInput, ip: string | null) {
  const businessId = auth.businessId;

  const business = await prisma.$transaction(async (tx) => {
    const updated = await tx.business.update({
      where: { id: businessId },
      data: {
        name: input.business.name,
        businessType: input.business.businessType ?? undefined,
        phone: input.business.phone ?? undefined,
        email: input.business.email ?? undefined,
        address: input.business.address ?? undefined,
        currency: input.business.currency,
        timezone: input.business.timezone,
        config: {
          onboardingCompleted: true,
          modules: input.modules,
          completedAt: new Date().toISOString(),
        },
      },
    });

    // Update the registration branch if it exists, otherwise create one.
    let branch = await tx.branch.findFirst({ where: { businessId }, orderBy: { createdAt: "asc" } });
    if (branch) {
      branch = await tx.branch.update({
        where: { id: branch.id },
        data: {
          name: input.branch.name,
          address: input.branch.address ?? undefined,
          phone: input.branch.phone ?? undefined,
        },
      });
    } else {
      branch = await tx.branch.create({
        data: {
          businessId,
          name: input.branch.name,
          address: input.branch.address,
          phone: input.branch.phone,
        },
      });
    }

    const resources = [];
    for (const resource of input.resources) {
      resources.push(
        await tx.resource.create({
          data: {
            businessId,
            branchId: branch.id,
            type: resource.type,
            name: resource.name,
            capacity: resource.capacity,
            baseRate: resource.baseRate,
            description: resource.description,
          },
        }),
      );
    }

    return { updated, branch, resources };
  });

  await makeAudit({ businessId, userId: auth.userId }, ip)(
    "business.onboarding_completed",
    "business",
    businessId,
    { branchId: business.branch.id, resources: business.resources.length },
  );
  await notifyBusiness({
    businessId,
    type: "onboarding.completed",
    title: "Workspace setup complete",
    body: `${business.updated.name} is ready — you can start taking bookings.`,
    data: { to: "/" },
  });

  const full = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    include: { branches: { orderBy: { createdAt: "asc" } } },
  });

  return { business: full, branch: business.branch, resourcesCreated: business.resources.length };
}

export async function updateBusiness(
  auth: AuthContextInput,
  input: {
    name?: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    website?: string | null;
    currency?: string;
    timezone?: string;
  },
  ip: string | null,
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.email !== undefined) data.email = input.email;
  if (input.address !== undefined) data.address = input.address;
  if (input.website !== undefined) data.website = input.website;
  if (input.currency !== undefined) data.currency = input.currency;
  if (input.timezone !== undefined) data.timezone = input.timezone;

  const business = await prisma.business.update({
    where: { id: auth.businessId },
    data,
  });

  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "business.updated",
    "business",
    auth.businessId,
    input,
  );
  await notifyBusiness({
    businessId: auth.businessId,
    type: "business.updated",
    title: "Business settings updated",
    body: "Your business profile was updated.",
    data: { to: "/settings" },
  });
  return business;
}

export async function getDashboardStats(auth: AuthContextInput) {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

  const [
    staff,
    roles,
    resources,
    branches,
    customers,
    bookings,
    todayBookings,
    orders,
    openOrders,
    stays,
    openStays,
    pendingHousekeeping,
    events,
    activeEvents,
    unreadNotifications,
  ] = await Promise.all([
    prisma.staff.count({ where: { businessId: auth.businessId } }),
    prisma.role.count({ where: { businessId: auth.businessId } }),
    prisma.resource.count({ where: { businessId: auth.businessId } }),
    prisma.branch.count({ where: { businessId: auth.businessId } }),
    prisma.customer.count({ where: { businessId: auth.businessId } }),
    prisma.booking.count({ where: { businessId: auth.businessId } }),
    prisma.booking.count({
      where: { businessId: auth.businessId, startAt: { gte: startOfDay, lt: endOfDay } },
    }),
    prisma.order.count({
      where: { businessId: auth.businessId, createdAt: { gte: startOfDay, lt: endOfDay } },
    }),
    prisma.order.count({
      where: { businessId: auth.businessId, status: { in: ["OPEN", "PREPARING", "READY", "SERVED"] } },
    }),
    prisma.booking.count({
      where: { businessId: auth.businessId, type: "STAY" },
    }),
    prisma.booking.count({
      where: { businessId: auth.businessId, type: "STAY", status: "CHECKED_IN" },
    }),
    prisma.housekeepingTask.count({
      where: { businessId: auth.businessId, status: { in: ["PENDING", "IN_PROGRESS"] } },
    }),
    prisma.booking.count({
      where: { businessId: auth.businessId, type: "EVENT" },
    }),
    prisma.booking.count({
      where: { businessId: auth.businessId, type: "EVENT", status: "CHECKED_IN" },
    }),
    prisma.notificationRecipient.count({ where: { userId: auth.userId, readAt: null } }),
  ]);

  return {
    staff,
    roles,
    resources,
    branches,
    customers,
    bookings,
    todayBookings,
    orders,
    openOrders,
    stays,
    openStays,
    pendingHousekeeping,
    events,
    activeEvents,
    unreadNotifications,
  };
}

export async function createBranch(
  auth: AuthContextInput,
  input: { name: string; address?: string; phone?: string },
  ip: string | null,
) {
  const branch = await prisma.branch.create({
    data: {
      businessId: auth.businessId,
      name: input.name,
      address: input.address,
      phone: input.phone,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "branch.created",
    "branch",
    branch.id,
    input,
  );
  return branch;
}

export async function updateBranch(
  auth: AuthContextInput,
  branchId: string,
  input: { name?: string; address?: string | null; phone?: string | null; active?: boolean },
  ip: string | null,
) {
  const existing = await prisma.branch.findFirst({
    where: { id: branchId, businessId: auth.businessId },
  });
  if (!existing) {
    throw new HttpError(404, "BRANCH_NOT_FOUND", "Branch not found");
  }

  const branch = await prisma.branch.update({
    where: { id: branchId },
    data: {
      name: input.name,
      address: input.address ?? undefined,
      phone: input.phone ?? undefined,
      active: input.active,
    },
  });
  await makeAudit({ businessId: auth.businessId, userId: auth.userId }, ip)(
    "branch.updated",
    "branch",
    branchId,
    input,
  );
  return branch;
}
