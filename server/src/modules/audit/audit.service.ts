import { Prisma } from "@prisma/client";
import type { AuditListQuery } from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { HttpError } from "../../middleware/error.js";
import type { AuthContextInput } from "../catalog/catalog.service.js";

function asAuditEntry(
  row: Prisma.AuditLogGetPayload<{ include: { user: { select: { id: true; name: true; email: true } } } }>,
) {
  return {
    id: row.id,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata: row.metadata as Record<string, unknown> | null,
    ip: row.ip,
    createdAt: row.createdAt.toISOString(),
    user: row.user
      ? { id: row.user.id, name: row.user.name, email: row.user.email }
      : null,
  };
}

export async function listAuditLogs(auth: AuthContextInput, query: AuditListQuery) {
  const where: Prisma.AuditLogWhereInput = { businessId: auth.businessId };
  if (query.action) where.action = query.action;
  if (query.entityType) where.entityType = query.entityType;
  if (query.entityId) where.entityId = query.entityId;
  if (query.userId) where.userId = query.userId;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: query.from } : {}),
      ...(query.to ? { lte: query.to } : {}),
    };
  }
  const search = query.search?.trim();
  if (search) {
    where.AND = [
      {
        OR: [
          { action: { contains: search, mode: "insensitive" } },
          { entityType: { contains: search, mode: "insensitive" } },
          { entityId: { contains: search, mode: "insensitive" } },
          { user: { name: { contains: search, mode: "insensitive" } } },
        ],
      },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit ?? 50, 1), 200),
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    total,
    entries: rows.map(asAuditEntry),
  };
}

export async function getAuditLog(auth: AuthContextInput, auditId: string) {
  const row = await prisma.auditLog.findFirst({
    where: { id: auditId, businessId: auth.businessId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!row) {
    throw new HttpError(404, "AUDIT_NOT_FOUND", "Audit entry not found");
  }
  return asAuditEntry(row);
}
