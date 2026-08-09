import { Router } from "express";
import { z } from "zod";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { send } from "../../utils/http.js";
import * as calendarService from "./calendar.service.js";

export const calendarRouter = Router();

const calendarQuerySchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
  branchId: z.string().max(64).optional(),
  resourceId: z.string().max(64).optional(),
});

calendarRouter.use(authenticate);

calendarRouter.get("/", requirePermission("calendar:view"), async (req, res) => {
  const query = calendarQuerySchema.parse(req.query);
  send(res, await calendarService.getCalendar(authOf(req), query));
});

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}
