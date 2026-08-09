import { Router } from "express";
import { reportExportSchema, reportRangeSchema } from "@pahuna/shared";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { send } from "../../utils/http.js";
import * as reportsService from "./reports.service.js";

export const reportsRouter = Router();

function authOf(req: { auth?: { userId: string; businessId: string; roleId: string } }) {
  return {
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  };
}

reportsRouter.use(authenticate);

reportsRouter.get("/overview", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.overview(authOf(req), query));
});

reportsRouter.get("/revenue", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.revenue(authOf(req), query));
});

reportsRouter.get("/bookings", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.bookings(authOf(req), query));
});

reportsRouter.get("/customers", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.customers(authOf(req), query));
});

reportsRouter.get("/resources", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.resources(authOf(req), query));
});

reportsRouter.get("/menu", requirePermission("reports:view"), async (req, res) => {
  const query = reportRangeSchema.parse(req.query);
  send(res, await reportsService.menu(authOf(req), query));
});

reportsRouter.get("/export", requirePermission("reports:export"), async (req, res) => {
  const query = reportExportSchema.parse(req.query);
  const { filename, csv } = await reportsService.exportDataset(authOf(req), query);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(csv);
});
