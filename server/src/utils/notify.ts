import { prisma } from "../prisma/client.js";

export interface NotifyParams {
  businessId: string;
  type: string;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
}

/**
 * In-app notification to every staff member whose role carries
 * `notifications:view`. Never throws — a failed notification must not break
 * the operation that triggered it.
 */
export async function notifyBusiness(params: NotifyParams): Promise<void> {
  try {
    const staff = await prisma.staff.findMany({
      where: { businessId: params.businessId },
      select: {
        userId: true,
        role: {
          select: {
            permissions: { select: { permission: { select: { key: true } } } },
          },
        },
      },
    });

    const recipientIds = staff
      .filter((s) => s.role.permissions.some((rp) => rp.permission.key === "notifications:view"))
      .map((s) => s.userId);
    if (recipientIds.length === 0) return;

    await prisma.$transaction(async (tx) => {
      const notification = await tx.notification.create({
        data: {
          businessId: params.businessId,
          type: params.type,
          title: params.title,
          body: params.body,
          data: params.data as object | undefined,
        },
      });
      await tx.notificationRecipient.createMany({
        data: recipientIds.map((userId) => ({ notificationId: notification.id, userId })),
      });
    });
  } catch (error) {
    console.error("Notification write failed:", error);
  }
}
