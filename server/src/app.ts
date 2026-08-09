import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { config } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { requestLogger } from "./middleware/request-id.js";
import { healthRouter } from "./routes/health.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { businessRouter, onboardingRouter } from "./modules/business/business.routes.js";
import { permissionsRouter, rolesRouter, staffRouter } from "./modules/admin/admin.routes.js";
import { notificationsRouter } from "./modules/notifications/notifications.routes.js";
import { customersRouter } from "./modules/customers/customers.routes.js";
import { resourcesRouter } from "./modules/resources/resources.routes.js";
import { catalogRouter } from "./modules/catalog/catalog.routes.js";
import { bookingsRouter } from "./modules/bookings/bookings.routes.js";
import { calendarRouter } from "./modules/calendar/calendar.routes.js";
import { menuRouter } from "./modules/menu/menu.routes.js";
import { ordersRouter } from "./modules/orders/orders.routes.js";
import { hotelRouter } from "./modules/hotel/hotel.routes.js";
import { venueRouter } from "./modules/venue/venue.routes.js";
import { financeRouter } from "./modules/finance/finance.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { portalRouter } from "./modules/portal/portal.routes.js";
import { publicRouter } from "./modules/portal/public.routes.js";
import { auditRouter } from "./modules/audit/audit.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  if (config.TRUST_PROXY !== "false") {
    app.set("trust proxy", config.TRUST_PROXY === "true" ? true : config.TRUST_PROXY);
  }
  app.use(helmet());
  app.use(requestLogger);
  app.use(cors({ origin: config.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use("/api", apiLimiter);

  app.get("/", (_req, res) => {
    res.json({ name: "PAHUNA API", version: "0.2.0", status: "ok" });
  });

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/onboarding", onboardingRouter);
  app.use("/api/v1/business", businessRouter);
  app.use("/api/v1/staff", staffRouter);
  app.use("/api/v1/roles", rolesRouter);
  app.use("/api/v1/permissions", permissionsRouter);
  app.use("/api/v1/notifications", notificationsRouter);
  app.use("/api/v1/customers", customersRouter);
  app.use("/api/v1/resources", resourcesRouter);
  app.use("/api/v1/catalog", catalogRouter);
  app.use("/api/v1/bookings", bookingsRouter);
  app.use("/api/v1/calendar", calendarRouter);
  app.use("/api/v1/menu", menuRouter);
  app.use("/api/v1/orders", ordersRouter);
  app.use("/api/v1/hotel", hotelRouter);
  app.use("/api/v1/venue", venueRouter);
app.use("/api/v1/finance", financeRouter);
app.use("/api/v1/reports", reportsRouter);
app.use("/api/v1/portal", portalRouter);
app.use("/api/v1/public", publicRouter);
app.use("/api/v1/audit", auditRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
