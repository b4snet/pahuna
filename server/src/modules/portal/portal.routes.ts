import { Router } from "express";
import {
  portalLinkCreatePaymentSchema,
  portalLinkCreateTableSchema,
  portalLinkListQuerySchema,
  portalSettingsSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { send } from "../../utils/http.js";
import * as portalService from "./portal.service.js";

export const portalRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

portalRouter.use(authenticate);
portalRouter.use(requirePermission("portal:manage"));

portalRouter.get("/settings", async (req, res) => {
  send(res, await portalService.getPortalSettings(authOf(req)));
});

portalRouter.patch("/settings", async (req, res) => {
  const input = portalSettingsSchema.parse(req.body);
  send(res, await portalService.updatePortalSettings(authOf(req), input, req.ip ?? null));
});

portalRouter.get("/links", async (req, res) => {
  const query = portalLinkListQuerySchema.parse(req.query);
  send(res, await portalService.listPortalLinks(authOf(req), query));
});

portalRouter.post("/links/payment", async (req, res) => {
  const input = portalLinkCreatePaymentSchema.parse(req.body);
  send(res, await portalService.createPaymentLink(authOf(req), input, req.ip ?? null));
});

portalRouter.post("/links/table", async (req, res) => {
  const input = portalLinkCreateTableSchema.parse(req.body);
  send(res, await portalService.createTableLink(authOf(req), input, req.ip ?? null));
});

portalRouter.post("/links/:id/revoke", async (req, res) => {
  send(res, await portalService.revokePortalLink(authOf(req), req.params.id as string, req.ip ?? null));
});

