import { Router } from "express";
import {
  roleCreateSchema,
  rolePermissionsSchema,
  roleUpdateSchema,
  staffCreateSchema,
  staffUpdateSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as adminService from "./admin.service.js";

export const staffRouter = Router();
export const rolesRouter = Router();
export const permissionsRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

// ---------------------------------------------------------------- staff

staffRouter.use(authenticate);

staffRouter.get("/", requirePermission("staff:view"), async (req, res) => {
  send(res, await adminService.listStaff(authOf(req)));
});

staffRouter.post("/", requirePermission("staff:manage"), validateBody(staffCreateSchema), async (req, res) => {
  send(res, await adminService.createStaff(authOf(req), req.body, req.ip ?? null));
});

staffRouter.patch(
  "/:id",
  requirePermission("staff:manage"),
  validateBody(staffUpdateSchema),
  async (req, res) => {
    send(res, await adminService.updateStaff(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

// ---------------------------------------------------------------- roles

rolesRouter.use(authenticate);

rolesRouter.get("/", requirePermission("roles:view"), async (req, res) => {
  send(res, await adminService.listRoles(authOf(req)));
});

rolesRouter.post("/", requirePermission("roles:manage"), validateBody(roleCreateSchema), async (req, res) => {
  send(res, await adminService.createRole(authOf(req), req.body, req.ip ?? null));
});

rolesRouter.patch(
  "/:id",
  requirePermission("roles:manage"),
  validateBody(roleUpdateSchema),
  async (req, res) => {
    send(res, await adminService.updateRole(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

rolesRouter.put(
  "/:id/permissions",
  requirePermission("roles:manage"),
  validateBody(rolePermissionsSchema),
  async (req, res) => {
    send(res, await adminService.setRolePermissions(authOf(req), String(req.params.id), req.body.permissionKeys, req.ip ?? null));
  },
);

// ---------------------------------------------------------------- permissions

permissionsRouter.get("/", authenticate, async (_req, res) => {
  send(res, adminService.listPermissions());
});
