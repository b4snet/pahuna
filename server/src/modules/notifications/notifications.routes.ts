import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { send } from "../../utils/http.js";
import * as notificationsService from "./notifications.service.js";

export const notificationsRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

notificationsRouter.use(authenticate, requirePermission("notifications:view"));

notificationsRouter.get("/", async (req, res) => {
  send(res, await notificationsService.listNotifications(authOf(req)));
});

notificationsRouter.get("/unread-count", async (req, res) => {
  send(res, await notificationsService.unreadCount(authOf(req)));
});

notificationsRouter.post("/read-all", async (req, res) => {
  send(res, await notificationsService.markAllRead(authOf(req)));
});

notificationsRouter.post("/:id/read", async (req, res) => {
  send(res, await notificationsService.markRead(authOf(req), String(req.params.id)));
});
