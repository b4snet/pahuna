import { Router } from "express";
import { z } from "zod";
import {
  orderCreateSchema,
  orderItemStatusSchema,
  orderListQuerySchema,
  orderPaymentSchema,
  orderStatusSchema,
  orderUpdateSchema,
  type PermissionKey,
} from "@pahuna/shared";
import { prisma } from "../../prisma/client.js";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/error.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as ordersService from "./orders.service.js";

export const ordersRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const STATUS_PERMISSION: Record<string, PermissionKey> = {
  PREPARING: "orders:update",
  READY: "orders:update",
  SERVED: "orders:update",
  COMPLETED: "orders:complete",
  CANCELLED: "orders:cancel",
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
const itemParam = z.object({ id: z.string().min(1), itemId: z.string().min(1) });

ordersRouter.use(authenticate);

ordersRouter.get("/", requirePermission("orders:view"), async (req, res) => {
  const query = orderListQuerySchema.parse(req.query);
  send(res, await ordersService.listOrders(authOf(req), query));
});

ordersRouter.get("/:id", requirePermission("orders:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await ordersService.getOrder(authOf(req), id));
});

ordersRouter.post("/", requirePermission("orders:create"), validateBody(orderCreateSchema), async (req, res) => {
  send(res, await ordersService.createOrder(authOf(req), req.body, req.ip ?? null));
});

ordersRouter.patch("/:id", requirePermission("orders:update"), validateBody(orderUpdateSchema), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await ordersService.updateOrder(authOf(req), id, req.body, req.ip ?? null));
});

ordersRouter.patch(
  "/:id/status",
  requirePermission("orders:update"),
  validateBody(orderStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    const permission = STATUS_PERMISSION[req.body.status as string];
    if (!permission) {
      throw new HttpError(400, "INVALID_STATUS", "That status change is not supported");
    }
    await assertPermission(authOf(req).roleId, permission);
    send(res, await ordersService.setOrderStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);

ordersRouter.patch(
  "/:id/items/:itemId/status",
  requirePermission("orders:update"),
  validateBody(orderItemStatusSchema),
  async (req, res) => {
    const { id, itemId } = itemParam.parse(req.params);
    send(res, await ordersService.setOrderItemStatus(authOf(req), id, itemId, req.body, req.ip ?? null));
  },
);

ordersRouter.post(
  "/:id/payments",
  requirePermission("payments:record"),
  validateBody(orderPaymentSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await ordersService.recordOrderPayment(authOf(req), id, req.body, req.ip ?? null));
  },
);

ordersRouter.delete("/:id", requirePermission("orders:cancel"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await ordersService.deleteOrder(authOf(req), id, req.ip ?? null));
});
