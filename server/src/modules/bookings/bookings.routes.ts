import { Router } from "express";
import { z } from "zod";
import {
  bookingCreateSchema,
  bookingListQuerySchema,
  bookingStatusSchema,
  bookingUpdateSchema,
  type PermissionKey,
} from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/error.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as bookingsService from "./bookings.service.js";

export const bookingsRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const STATUS_PERMISSION: Record<string, PermissionKey> = {
  CONFIRMED: "bookings:confirm",
  CHECKED_IN: "bookings:update",
  COMPLETED: "bookings:complete",
  CANCELLED: "bookings:cancel",
  NO_SHOW: "bookings:update",
  REJECTED: "bookings:update",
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

const idParam = z.object({ id: z.string().min(1) });

bookingsRouter.use(authenticate);

bookingsRouter.get("/", requirePermission("bookings:view"), async (req, res) => {
  const query = bookingListQuerySchema.parse(req.query);
  send(res, await bookingsService.listBookings(authOf(req), query));
});

bookingsRouter.get("/availability", requirePermission("bookings:view"), async (req, res) => {
  const schema = z.object({
    resourceIds: z.string(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  });
  const query = schema.parse(req.query);
  send(res, await bookingsService.listAvailability(authOf(req), query));
});

bookingsRouter.post(
  "/",
  requirePermission("bookings:create"),
  validateBody(bookingCreateSchema),
  async (req, res) => {
    send(res, await bookingsService.createBooking(authOf(req), req.body, req.ip ?? null));
  },
);

bookingsRouter.get("/:id", requirePermission("bookings:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await bookingsService.getBooking(authOf(req), id));
});

bookingsRouter.patch(
  "/:id",
  requirePermission("bookings:update"),
  validateBody(bookingUpdateSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await bookingsService.updateBooking(authOf(req), id, req.body, req.ip ?? null));
  },
);

bookingsRouter.patch(
  "/:id/status",
  requirePermission("bookings:update"),
  validateBody(bookingStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    const permission = STATUS_PERMISSION[req.body.status as string];
    if (!permission) {
      throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
    }
    await assertPermission(authOf(req).roleId, permission);
    send(res, await bookingsService.setBookingStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);

bookingsRouter.delete("/:id", requirePermission("bookings:delete"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await bookingsService.deleteBooking(authOf(req), id, req.ip ?? null));
});
