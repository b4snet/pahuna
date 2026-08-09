import { Router } from "express";
import {
  branchCreateSchema,
  branchUpdateSchema,
  businessUpdateSchema,
  onboardingSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as businessService from "./business.service.js";

export const onboardingRouter = Router();
export const businessRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

onboardingRouter.post("/", authenticate, validateBody(onboardingSchema), async (req, res) => {
  send(res, await businessService.completeOnboarding(authOf(req), req.body, req.ip ?? null));
});

businessRouter.use(authenticate);

businessRouter.get("/", async (req, res) => {
  send(res, await businessService.getBusiness(authOf(req)));
});

businessRouter.get("/stats", async (req, res) => {
  send(res, await businessService.getDashboardStats(authOf(req)));
});

businessRouter.patch(
  "/",
  requirePermission("settings:manage"),
  validateBody(businessUpdateSchema),
  async (req, res) => {
    send(res, await businessService.updateBusiness(authOf(req), req.body, req.ip ?? null));
  },
);

businessRouter.post(
  "/branches",
  requirePermission("branches:manage"),
  validateBody(branchCreateSchema),
  async (req, res) => {
    send(res, await businessService.createBranch(authOf(req), req.body, req.ip ?? null));
  },
);

businessRouter.patch(
  "/branches/:id",
  requirePermission("branches:manage"),
  validateBody(branchUpdateSchema),
  async (req, res) => {
    send(res, await businessService.updateBranch(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);
