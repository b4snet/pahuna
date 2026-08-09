import type { PrismaClient } from "@prisma/client";
import { prisma } from "../prisma/client.js";

type PrismaLike = Pick<PrismaClient, "auditLog">;

export async function auditLog(
  client: PrismaLike,
  params: {
    businessId: string;
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata?: Record<string, unknown>;
    ip?: string | null;
  },
): Promise<void> {
  try {
    await client.auditLog.create({
      data: {
        businessId: params.businessId,
        userId: params.userId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        metadata: params.metadata ? (params.metadata as object) : undefined,
        ip: params.ip ?? undefined,
      },
    });
  } catch (error) {
    // Audit logging must never break the primary operation.
    console.error("Audit log write failed:", error);
  }
}

/** Convenience wrapper bound to the shared client + current request context. */
export function makeAudit(auth: { businessId: string; userId: string } | undefined, ip?: string | null) {
  return (action: string, entityType: string, entityId: string, metadata?: Record<string, unknown>) =>
    auditLog(prisma, {
      businessId: auth?.businessId ?? "system",
      userId: auth?.userId ?? "system",
      action,
      entityType,
      entityId,
      metadata,
      ip,
    });
}
