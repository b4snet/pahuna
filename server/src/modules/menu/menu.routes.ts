import { Router } from "express";
import {
  menuCategoryCreateSchema,
  menuCategoryUpdateSchema,
  menuItemCreateSchema,
  menuItemUpdateSchema,
  menuListQuerySchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as menuService from "./menu.service.js";

export const menuRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

menuRouter.use(authenticate);

// categories
menuRouter.get("/categories", requirePermission("menu:view"), async (req, res) => {
  send(res, await menuService.listMenuCategories(authOf(req)));
});

menuRouter.post(
  "/categories",
  requirePermission("menu:manage"),
  validateBody(menuCategoryCreateSchema),
  async (req, res) => {
    send(res, await menuService.createMenuCategory(authOf(req), req.body, req.ip ?? null));
  },
);

menuRouter.patch(
  "/categories/:id",
  requirePermission("menu:manage"),
  validateBody(menuCategoryUpdateSchema),
  async (req, res) => {
    send(res, await menuService.updateMenuCategory(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

menuRouter.delete("/categories/:id", requirePermission("menu:manage"), async (req, res) => {
  send(res, await menuService.deleteMenuCategory(authOf(req), String(req.params.id), req.ip ?? null));
});

// items
menuRouter.get("/items", requirePermission("menu:view"), async (req, res) => {
  const query = menuListQuerySchema.parse(req.query);
  send(res, await menuService.listMenuItems(authOf(req), query));
});

menuRouter.post(
  "/items",
  requirePermission("menu:manage"),
  validateBody(menuItemCreateSchema),
  async (req, res) => {
    send(res, await menuService.createMenuItem(authOf(req), req.body, req.ip ?? null));
  },
);

menuRouter.patch(
  "/items/:id",
  requirePermission("menu:manage"),
  validateBody(menuItemUpdateSchema),
  async (req, res) => {
    send(res, await menuService.updateMenuItem(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

menuRouter.delete("/items/:id", requirePermission("menu:manage"), async (req, res) => {
  send(res, await menuService.deleteMenuItem(authOf(req), String(req.params.id), req.ip ?? null));
});
