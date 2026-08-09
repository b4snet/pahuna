import { Router } from "express";
import { z } from "zod";
import {
  invoiceCreateSchema,
  invoiceListQuerySchema,
  invoiceStatusSchema,
  paymentCreateSchema,
  paymentListQuerySchema,
  paymentRefundSchema,
} from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { requireIdempotency } from "../../middleware/idempotency.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as financeService from "./finance.service.js";

export const financeRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

const idParam = z.object({ id: z.string().min(1) });

financeRouter.use(authenticate);

// ---------------------------------------------------------------- summary

financeRouter.get("/summary", requirePermission("payments:view"), async (req, res) => {
  send(res, await financeService.financeSummary(authOf(req)));
});

// ---------------------------------------------------------------- payments

financeRouter.get("/payments", requirePermission("payments:view"), async (req, res) => {
  const query = paymentListQuerySchema.parse(req.query);
  send(res, await financeService.listPayments(authOf(req), query));
});

financeRouter.get("/payments/:id", requirePermission("payments:view"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await financeService.getPayment(authOf(req), id));
});

financeRouter.post(
  "/payments",
  requirePermission("payments:record"),
  requireIdempotency("finance.payment.record"),
  validateBody(paymentCreateSchema),
  async (req, res) => {
    send(res, await financeService.recordBookingPayment(authOf(req), req.body, req.ip ?? null));
  },
);

financeRouter.post(
  "/payments/:id/refund",
  requirePermission("payments:refund"),
  requireIdempotency("finance.payment.refund"),
  validateBody(paymentRefundSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await financeService.refundPayment(authOf(req), id, req.body, req.ip ?? null));
  },
);

// ---------------------------------------------------------------- invoices

financeRouter.get("/invoices", requirePermission("invoices:manage"), async (req, res) => {
  const query = invoiceListQuerySchema.parse(req.query);
  send(res, await financeService.listInvoices(authOf(req), query));
});

financeRouter.get("/invoices/:id", requirePermission("invoices:manage"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await financeService.getInvoice(authOf(req), id));
});

financeRouter.post(
  "/invoices",
  requirePermission("invoices:manage"),
  validateBody(invoiceCreateSchema),
  async (req, res) => {
    send(res, await financeService.createInvoice(authOf(req), req.body, req.ip ?? null));
  },
);

financeRouter.patch(
  "/invoices/:id/status",
  requirePermission("invoices:manage"),
  validateBody(invoiceStatusSchema),
  async (req, res) => {
    const { id } = idParam.parse(req.params);
    send(res, await financeService.setInvoiceStatus(authOf(req), id, req.body, req.ip ?? null));
  },
);

financeRouter.delete("/invoices/:id", requirePermission("invoices:manage"), async (req, res) => {
  const { id } = idParam.parse(req.params);
  send(res, await financeService.deleteInvoice(authOf(req), id, req.ip ?? null));
});
