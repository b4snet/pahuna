import { Router } from "express";
import { z } from "zod";
import { resourceCreateSchema, resourceUpdateSchema } from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as resourcesService from "./resources.service.js";

export const resourcesRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const listQuerySchema = z.object({
  search: z.string().max(120).optional(),
  type: z.string().max(20).optional(),
  branchId: z.string().max(64).optional(),
  status: z.string().max(20).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

resourcesRouter.use(authenticate);

resourcesRouter.get("/", requirePermission("resources:view"), async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  send(res, await resourcesService.listResources(authOf(req), query));
});

resourcesRouter.post(
  "/",
  requirePermission("resources:create"),
  validateBody(resourceCreateSchema),
  async (req, res) => {
    send(res, await resourcesService.createResource(authOf(req), req.body, req.ip ?? null));
  },
);

resourcesRouter.patch(
  "/:id",
  requirePermission("resources:update"),
  validateBody(resourceUpdateSchema),
  async (req, res) => {
    send(res, await resourcesService.updateResource(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

resourcesRouter.delete("/:id", requirePermission("resources:delete"), async (req, res) => {
  send(res, await resourcesService.deleteResource(authOf(req), String(req.params.id), req.ip ?? null));
});
