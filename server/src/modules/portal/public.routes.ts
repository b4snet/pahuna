import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import {
  portalBookingCreateSchema,
  portalPaymentPaySchema,
  portalTableOrderCreateSchema,
} from "@pahuna/shared";
import { send } from "../../utils/http.js";
import { requireIdempotency } from "../../middleware/idempotency.js";
import * as publicService from "./public.service.js";

export const publicRouter = Router();

/**
 * Public write endpoints are abuse-prone (spam bookings, payment retries,
 * bulk QR orders). Tight per-IP window separate from the general /api limiter.
 */
const publicWriteLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

const publicAvailabilityQuerySchema = z.object({
  branchId: z.string().max(64).optional(),
  resourceIds: z.string().max(2000).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

const tokenParamSchema = z.object({ token: z.string().min(1).max(200) });

publicRouter.get("/business/:slug", async (req, res) => {
  send(res, await publicService.getPublicBusiness(req.params.slug as string));
});

publicRouter.get("/business/:slug/availability", async (req, res) => {
  const query = publicAvailabilityQuerySchema.parse(req.query);
  send(res, await publicService.getPublicAvailability(req.params.slug as string, query));
});

publicRouter.post("/business/:slug/bookings", publicWriteLimiter, async (req, res) => {
  const input = portalBookingCreateSchema.parse(req.body);
  send(res, await publicService.createPublicBooking(req.params.slug as string, input, req.ip ?? null));
});

publicRouter.get("/bookings/:token", async (req, res) => {
  const { token } = tokenParamSchema.parse(req.params);
  send(res, await publicService.getPublicBooking(token));
});

publicRouter.post(
  "/bookings/:token/cancel",
  publicWriteLimiter,
  requireIdempotency("public.booking.cancel"),
  async (req, res) => {
    const { token } = tokenParamSchema.parse(req.params);
    send(res, await publicService.cancelPublicBooking(token, req.ip ?? null));
  },
);

publicRouter.get("/links/:token", async (req, res) => {
  const { token } = tokenParamSchema.parse(req.params);
  send(res, await publicService.resolvePaymentLink(token));
});

publicRouter.post(
  "/links/:token/pay",
  publicWriteLimiter,
  requireIdempotency("public.payment.pay"),
  async (req, res) => {
    const params = tokenParamSchema.parse(req.params);
    const input = portalPaymentPaySchema.parse(req.body);
    send(res, await publicService.payPaymentLink(params.token, input, req.ip ?? null));
  },
);

publicRouter.get("/table/:token", async (req, res) => {
  const { token } = tokenParamSchema.parse(req.params);
  send(res, await publicService.getTableMenu(token));
});

publicRouter.post(
  "/table/:token/orders",
  publicWriteLimiter,
  requireIdempotency("public.table.order"),
  async (req, res) => {
    const params = tokenParamSchema.parse(req.params);
    const input = portalTableOrderCreateSchema.parse(req.body);
    send(res, await publicService.createTableOrder(params.token, input, req.ip ?? null));
  },
);

