import { Router } from "express";
import { z } from "zod";
import { auditListQuerySchema } from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { send } from "../../utils/http.js";
import * as auditService from "./audit.service.js";

export const auditRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const idParam = z.object({ id: z.string().min(1) });

auditRouter.use(authenticate);

auditRouter.get("/", requirePermission("audit:view"), async (req, res) => {
  const query = auditListQuerySchema.parse(req.query);
  send(res, await auditService.listAuditLogs(authOf(req), query));
});

auditRouter.get("/:id", requirePermission("audit:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await auditService.getAuditLog(authOf(req), id));
});
