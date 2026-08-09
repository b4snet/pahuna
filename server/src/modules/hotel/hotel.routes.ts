import { Router } from "express";
import { z } from "zod";
import {
  housekeepingListQuerySchema,
  housekeepingTaskCreateSchema,
  housekeepingTaskStatusSchema,
  housekeepingTaskUpdateSchema,
  roomTypeCreateSchema,
  roomTypeUpdateSchema,
  stayCreateSchema,
  stayListQuerySchema,
  stayStatusSchema,
  type PermissionKey,
} from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/error.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as hotelService from "./hotel.service.js";

export const hotelRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const idParam = z.object({ id: z.string().min(1) });

const STAY_STATUS_PERMISSION: Record<string, PermissionKey> = {
  CONFIRMED: "bookings:confirm",
  CHECKED_IN: "hotel:checkin",
  COMPLETED: "hotel:checkin",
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

hotelRouter.use(authenticate);

// ---------------------------------------------------------------- room types

hotelRouter.get("/room-types", requirePermission("hotel:view"), async (req, res) => {
  send(res, await hotelService.listRoomTypes(authOf(req)));
});

hotelRouter.post(
  "/room-types",
  requirePermission("hotel:manage"),
  validateBody(roomTypeCreateSchema),
  async (req, res) => {
    send(res, await hotelService.createRoomType(authOf(req), req.body, req.ip ?? null));
  },
);

hotelRouter.patch(
  "/room-types/:id",
  requirePermission("hotel:manage"),
  validateBody(roomTypeUpdateSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await hotelService.updateRoomType(authOf(req), id, req.body, req.ip ?? null));
  },
);

hotelRouter.delete("/room-types/:id", requirePermission("hotel:manage"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await hotelService.deleteRoomType(authOf(req), id, req.ip ?? null));
});

// ---------------------------------------------------------------- rooms

const roomListQuerySchema = z.object({
  branchId: z.string().max(64).optional(),
  status: z.string().max(20).optional(),
  search: z.string().max(120).optional(),
});

hotelRouter.get("/rooms", requirePermission("hotel:view"), async (req, res) => {
  const query = roomListQuerySchema.parse(req.query);
  send(res, await hotelService.listRooms(authOf(req), query));
});

// ---------------------------------------------------------------- stays

hotelRouter.get("/stays", requirePermission("hotel:view"), async (req, res) => {
  const query = stayListQuerySchema.parse(req.query);
  send(res, await hotelService.listStays(authOf(req), query));
});

hotelRouter.post(
  "/stays",
  requirePermission("bookings:create"),
  validateBody(stayCreateSchema),
  async (req, res) => {
    send(res, await hotelService.createStay(authOf(req), req.body, req.ip ?? null));
  },
);

hotelRouter.get("/stays/:id", requirePermission("hotel:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await hotelService.getStay(authOf(req), id));
});

hotelRouter.patch(
  "/stays/:id/status",
  requirePermission("hotel:view"),
  validateBody(stayStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    const permission = STAY_STATUS_PERMISSION[req.body.status as string];
    if (!permission) {
      throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
    }
    await assertPermission(authOf(req).roleId, permission);
    send(res, await hotelService.setStayStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);

hotelRouter.delete("/stays/:id", requirePermission("bookings:delete"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await hotelService.deleteStay(authOf(req), id, req.ip ?? null));
});

// ---------------------------------------------------------------- housekeeping

hotelRouter.get("/housekeeping", requirePermission("hotel:view"), async (req, res) => {
  const query = housekeepingListQuerySchema.parse(req.query);
  send(res, await hotelService.listHousekeeping(authOf(req), query));
});

hotelRouter.post(
  "/housekeeping",
  requirePermission("hotel:housekeeping"),
  validateBody(housekeepingTaskCreateSchema),
  async (req, res) => {
    send(res, await hotelService.createHousekeepingTask(authOf(req), req.body, req.ip ?? null));
  },
);

hotelRouter.patch(
  "/housekeeping/:id",
  requirePermission("hotel:housekeeping"),
  validateBody(housekeepingTaskUpdateSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await hotelService.updateHousekeepingTask(authOf(req), id, req.body, req.ip ?? null));
  },
);

hotelRouter.patch(
  "/housekeeping/:id/status",
  requirePermission("hotel:housekeeping"),
  validateBody(housekeepingTaskStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await hotelService.setHousekeepingStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);
