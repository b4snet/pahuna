import type { RequestHandler } from "express";
import type { PermissionKey } from "@pahuna/shared";
import { prisma } from "../prisma/client.js";
import { verifyAccessToken, type AccessTokenPayload } from "../utils/tokens.js";
import { HttpError } from "./error.js";

export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    next(new HttpError(401, "UNAUTHORIZED", "Missing access token"));
    return;
  }

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    next(new HttpError(401, "UNAUTHORIZED", "Invalid or expired access token"));
    return;
  }

  try {
    const session = await prisma.session.findUnique({ where: { id: payload.sid } });
    if (!session) {
      next(new HttpError(401, "SESSION_NOT_FOUND", "Session no longer exists"));
      return;
    }
    if (session.revokedAt) {
      next(new HttpError(401, "SESSION_REVOKED", "This session has been revoked"));
      return;
    }
    if (session.expiresAt < new Date()) {
      next(new HttpError(401, "SESSION_EXPIRED", "This session has expired"));
      return;
    }

    req.auth = {
      userId: payload.sub,
      sessionId: payload.sid,
      businessId: payload.businessId,
      roleId: payload.roleId,
    };
    req.businessId = payload.businessId;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Server-side RBAC. Never trusts the frontend.
 * The Owner role is an implicit super-admin; every other role must hold
 * the requested permission in the database.
 */
export function requirePermission(permission: PermissionKey): RequestHandler {
  return async (req, _res, next) => {
    try {
      const auth = req.auth;
      if (!auth) {
        next(new HttpError(401, "UNAUTHORIZED", "Missing access token"));
        return;
      }

      const role = await prisma.role.findUnique({
        where: { id: auth.roleId },
        select: { name: true },
      });
      if (!role) {
        next(new HttpError(403, "FORBIDDEN", "Your role is no longer valid"));
        return;
      }

      if (role.name === "Owner") {
        next();
        return;
      }

      const granted = await prisma.rolePermission.findFirst({
        where: { roleId: auth.roleId, permission: { key: permission } },
        select: { id: true },
      });

      if (!granted) {
        next(new HttpError(403, "FORBIDDEN", "You do not have permission to do that"));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
