import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  loginSchema,
  refreshSchema,
  registerSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
} from "@pahuna/shared";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";
import { send } from "../../utils/http.js";
import * as authService from "./auth.service.js";

const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

export const authRouter = Router();

function requestContext(req: { ip?: string; headers: { "user-agent"?: string } }) {
  return {
    ip: req.ip ?? null,
    userAgent: req.headers["user-agent"] ?? null,
  };
}

authRouter.post("/register", authLimiter, validateBody(registerSchema), async (req, res) => {
  const { ip, userAgent } = requestContext(req);
  send(res, await authService.register(req.body, ip, userAgent));
});

authRouter.post("/login", authLimiter, validateBody(loginSchema), async (req, res) => {
  const { ip, userAgent } = requestContext(req);
  send(res, await authService.login(req.body.email, req.body.password, ip, userAgent));
});

authRouter.post("/refresh", authLimiter, validateBody(refreshSchema), async (req, res) => {
  const { ip, userAgent } = requestContext(req);
  send(res, await authService.refresh(req.body.refreshToken, ip, userAgent));
});

authRouter.post("/logout", authenticate, async (req, res) => {
  await authService.logout(req.auth!.sessionId, req.ip ?? null);
  send(res, { ok: true });
});

authRouter.get("/me", authenticate, async (req, res) => {
  send(res, await authService.me({
    userId: req.auth!.userId,
    businessId: req.auth!.businessId,
    roleId: req.auth!.roleId,
  }));
});

authRouter.post(
  "/request-password-reset",
  authLimiter,
  validateBody(requestPasswordResetSchema),
  async (req, res) => {
    send(res, await authService.requestPasswordReset(req.body.email));
  },
);

authRouter.post(
  "/reset-password",
  authLimiter,
  validateBody(resetPasswordSchema),
  async (req, res) => {
    send(res, await authService.resetPassword(req.body.token, req.body.newPassword));
  },
);
