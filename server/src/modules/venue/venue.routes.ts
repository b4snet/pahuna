import { Router } from "express";
import { z } from "zod";
import {
  eventCreateSchema,
  eventListQuerySchema,
  eventStatusSchema,
  eventTypeCreateSchema,
  eventTypeUpdateSchema,
  type PermissionKey,
} from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/error.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as venueService from "./venue.service.js";

export const venueRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const idParam = z.object({ id: z.string().min(1) });

const EVENT_STATUS_PERMISSION: Record<string, PermissionKey> = {
  CONFIRMED: "bookings:confirm",
  CHECKED_IN: "bookings:update",
  COMPLETED: "bookings:complete",
  NO_SHOW: "bookings:cancel",
  CANCELLED: "bookings:cancel",
};

async function assertPermission(roleId: string, permission: PermissionKey) {
  const role = await prisma.role.findUnique({ where: { id: roleId }, select: { name: true } });
  if (!role) {
    throw new HttpError(403, "FORBIDDEN", "Your role is no longer valid");
  }
  if (role.name === "Owner") return;

  const granted = await prisma.rolePermission.findFirst({
    where: { roleId, permission: { key: permission } },
    select: { id: true },
  });
  if (!granted) {
    throw new HttpError(403, "FORBIDDEN", "You do not have permission to do that");
  }
}

venueRouter.use(authenticate);

// ---------------------------------------------------------------- event types

venueRouter.get("/event-types", requirePermission("venue:view"), async (req, res) => {
  send(res, await venueService.listEventTypes(authOf(req)));
});

venueRouter.post(
  "/event-types",
  requirePermission("venue:manage"),
  validateBody(eventTypeCreateSchema),
  async (req, res) => {
    send(res, await venueService.createEventType(authOf(req), req.body, req.ip ?? null));
  },
);

venueRouter.patch(
  "/event-types/:id",
  requirePermission("venue:manage"),
  validateBody(eventTypeUpdateSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await venueService.updateEventType(authOf(req), id, req.body, req.ip ?? null));
  },
);

venueRouter.delete("/event-types/:id", requirePermission("venue:manage"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await venueService.deleteEventType(authOf(req), id, req.ip ?? null));
});

// ---------------------------------------------------------------- halls

const hallListQuerySchema = z.object({
  branchId: z.string().max(64).optional(),
  status: z.string().max(20).optional(),
  search: z.string().max(120).optional(),
});

venueRouter.get("/halls", requirePermission("venue:view"), async (req, res) => {
  const query = hallListQuerySchema.parse(req.query);
  send(res, await venueService.listHalls(authOf(req), query));
});

// ---------------------------------------------------------------- events

venueRouter.get("/events", requirePermission("venue:view"), async (req, res) => {
  const query = eventListQuerySchema.parse(req.query);
  send(res, await venueService.listEvents(authOf(req), query));
});

venueRouter.post(
  "/events",
  requirePermission("bookings:create"),
  validateBody(eventCreateSchema),
  async (req, res) => {
    send(res, await venueService.createEvent(authOf(req), req.body, req.ip ?? null));
  },
);

venueRouter.get("/events/:id", requirePermission("venue:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await venueService.getEvent(authOf(req), id));
});

venueRouter.patch(
  "/events/:id/status",
  requirePermission("venue:view"),
  validateBody(eventStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    const permission = EVENT_STATUS_PERMISSION[req.body.status as string];
    if (!permission) {
      throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
    }
    await assertPermission(authOf(req).roleId, permission);
    send(res, await venueService.setEventStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);

venueRouter.delete("/events/:id", requirePermission("bookings:delete"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await venueService.deleteEvent(authOf(req), id, req.ip ?? null));
});
