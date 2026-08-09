import { Router } from "express";
import { z } from "zod";
import {
  customerCreateSchema,
  customerNoteCreateSchema,
  customerUpdateSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as customersService from "./customers.service.js";

export const customersRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const listQuerySchema = z.object({
  search: z.string().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

customersRouter.use(authenticate);

customersRouter.get("/", requirePermission("customers:view"), async (req, res) => {
  const query = listQuerySchema.parse(req.query);
  send(res, await customersService.listCustomers(authOf(req), query));
});

customersRouter.post(
  "/",
  requirePermission("customers:create"),
  validateBody(customerCreateSchema),
  async (req, res) => {
    send(res, await customersService.createCustomer(authOf(req), req.body, req.ip ?? null));
  },
);

customersRouter.get("/:id", requirePermission("customers:view"), async (req, res) => {
  send(res, await customersService.getCustomer(authOf(req), String(req.params.id)));
});

customersRouter.patch(
  "/:id",
  requirePermission("customers:update"),
  validateBody(customerUpdateSchema),
  async (req, res) => {
    send(res, await customersService.updateCustomer(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);

customersRouter.post(
  "/:id/notes",
  requirePermission("customers:update"),
  validateBody(customerNoteCreateSchema),
  async (req, res) => {
    send(res, await customersService.addCustomerNote(authOf(req), String(req.params.id), req.body, req.ip ?? null));
  },
);
