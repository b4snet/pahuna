import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { config } from "../config/env.js";

export interface AccessTokenPayload {
  /** userId */
  sub: string;
  /** sessionId */
  sid: string;
  /** active businessId for the tenant scope */
  businessId: string;
  /** roleId within that business */
  roleId: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, config.JWT_ACCESS_SECRET, {
    expiresIn: config.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const payload = jwt.verify(token, config.JWT_ACCESS_SECRET);
  if (
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    typeof payload.sid !== "string" ||
    typeof payload.businessId !== "string" ||
    typeof payload.roleId !== "string"
  ) {
    throw new Error("Invalid access token payload");
  }
  return {
    sub: payload.sub,
    sid: payload.sid,
    businessId: payload.businessId,
    roleId: payload.roleId,
  };
}

export interface RefreshTokenPair {
  /** plain token to hand to the client (shown once) */
  token: string;
  /** stored hash for lookups */
  hash: string;
}

export function generateRefreshToken(): RefreshTokenPair {
  const token = randomBytes(48).toString("base64url");
  return { token, hash: hashRefreshToken(token) };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateResetToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashRefreshToken(token) };
}

export function sessionTtlDays(): Date {
  const date = new Date();
  date.setDate(date.getDate() + config.REFRESH_TOKEN_TTL_DAYS);
  return date;
}
