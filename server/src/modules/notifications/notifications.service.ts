import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";

export interface AuthContextInput {
  userId: string;
  businessId: string;
  roleId: string;
}

export async function listNotifications(auth: AuthContextInput) {
  const notifications = await prisma.notification.findMany({
    where: { businessId: auth.businessId, recipients: { some: { userId: auth.userId } } },
    include: { recipients: { where: { userId: auth.userId }, select: { readAt: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return notifications.map((notification) => ({
    id: notification.id,
    type: notification.type,
    title: notification.title,
    body: notification.body,
    data: (notification.data as Record<string, unknown> | null) ?? null,
    createdAt: notification.createdAt.toISOString(),
    read: notification.recipients[0]?.readAt != null,
  }));
}

export async function unreadCount(auth: AuthContextInput) {
  const count = await prisma.notificationRecipient.count({
    where: { userId: auth.userId, readAt: null },
  });
  return { count };
}

export async function markRead(auth: AuthContextInput, notificationId: string) {
  const updated = await prisma.notificationRecipient.updateMany({
    where: {
      notificationId,
      userId: auth.userId,
      notification: { businessId: auth.businessId },
    },
    data: { readAt: new Date() },
  });
  if (updated.count === 0) {
    throw new HttpError(404, "NOTIFICATION_NOT_FOUND", "Notification not found");
  }
  return { ok: true };
}

export async function markAllRead(auth: AuthContextInput) {
  const { count } = await prisma.notificationRecipient.updateMany({
    where: { userId: auth.userId, readAt: null },
    data: { readAt: new Date() },
  });
  return { count };
}
