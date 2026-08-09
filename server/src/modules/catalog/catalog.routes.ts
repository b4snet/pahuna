import { Router } from "express";
import { z } from "zod";
import {
  packageCreateSchema,
  packageUpdateSchema,
  serviceCategoryCreateSchema,
  serviceCategoryUpdateSchema,
  serviceCreateSchema,
  serviceUpdateSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as catalogService from "./catalog.service.js";

export const catalogRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const listQuerySchema = z.object({
  search: z.string().max(120).optional(),
  categoryId: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

catalogRouter.use(authenticate);

// categories
catalogRouter.get("/categories", requirePermission("catalog:view"), async (req, res) => {
  send(res, await catalogService.listServiceCategories(authOf(req)));
});

catalogRouter.post(
  "/categories",
  requirePermission("catalog:manage"),
  validateBody(serviceCategoryCreateSchema),
  async (req, res) => {
    send(res, await catalogService.createServiceCategory(authOf(req), req.body, req.ip ?? null));
  },
);

catalogRouter.patch(
  "/categories/:id",
  requirePermission("catalog:manage"),
  validateBody(serviceCategoryUpdateSchema),
  async (req, res) => {
    send(res, await catalogService.updateServiceCategory(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

catalogRouter.delete("/categories/:id", requirePermission("catalog:manage"), async (req, res) => {
  send(res, await catalogService.deleteServiceCategory(authOf(req), String(req.params.id), req.ip ?? null));
});

// services
catalogRouter.get("/services", requirePermission("catalog:view"), async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  send(res, await catalogService.listServices(authOf(req), query));
});

catalogRouter.post(
  "/services",
  requirePermission("catalog:manage"),
  validateBody(serviceCreateSchema),
  async (req, res) => {
    send(res, await catalogService.createService(authOf(req), req.body, req.ip ?? null));
  },
);

catalogRouter.patch(
  "/services/:id",
  requirePermission("catalog:manage"),
  validateBody(serviceUpdateSchema),
  async (req, res) => {
    send(res, await catalogService.updateService(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

catalogRouter.delete("/services/:id", requirePermission("catalog:manage"), async (req, res) => {
  send(res, await catalogService.deleteService(authOf(req), String(req.params.id), req.ip ?? null));
});

// packages
catalogRouter.get("/packages", requirePermission("catalog:view"), async (req, res) => {
  send(res, await catalogService.listPackages(authOf(req)));
});

catalogRouter.post(
  "/packages",
  requirePermission("catalog:manage"),
  validateBody(packageCreateSchema),
  async (req, res) => {
    send(res, await catalogService.createPackage(authOf(req), req.body, req.ip ?? null));
  },
);

catalogRouter.patch(
  "/packages/:id",
  requirePermission("catalog:manage"),
  validateBody(packageUpdateSchema),
  async (req, res) => {
    send(res, await catalogService.updatePackage(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

catalogRouter.delete("/packages/:id", requirePermission("catalog:manage"), async (req, res) => {
  send(res, await catalogService.deletePackage(authOf(req), String(req.params.id), req.ip ?? null));
});
