import type { RequestHandler } from "express";
import { createHash } from "node:crypto";

interface StoredResponse {
  status: number;
  body: unknown;
  expiresAt: number;
}

/**
 * Duplicate-submission protection for payment-like endpoints. The client sends
 * an `Idempotency-Key` header; within the TTL window identical keys on the same
 * route return the cached response instead of re-executing the handler.
 *
 * The store is in-process, which is correct for a single Node instance. If the
 * API is ever scaled out, swap this for a shared store (Redis/Postgres).
 */
const TTL_MS = 10 * 60 * 1000;
const MAX_KEYS = 10_000;
const store = new Map<string, StoredResponse>();

function prune(): void {
  const now = Date.now();
  for (const [key, value] of store) {
    if (value.expiresAt < now) store.delete(key);
  }
}

export function requireIdempotency(scope: string): RequestHandler {
  return (req, res, next) => {
    const header = req.headers["idempotency-key"];
    if (Array.isArray(header) || typeof header !== "string" || header.length < 8 || header.length > 128) {
      res.status(400).json({
        error: { code: "MISSING_IDEMPOTENCY_KEY", message: "An Idempotency-Key header (8-128 chars) is required" },
      });
      return;
    }

    const fingerprint = req.auth
      ? `${scope}:${req.auth.businessId}:${req.auth.userId}:${header}`
      : `${scope}:anon:${req.ip}:${header}`;
    const key = createHash("sha256").update(fingerprint).digest("hex");

    const existing = store.get(key);
    if (existing) {
      if (existing.expiresAt < Date.now()) {
        store.delete(key);
      } else {
        res.status(existing.status).json(existing.body);
        return;
      }
    }

    const originalJson = res.json.bind(res);
    res.json = (body: unknown) => {
      if (store.size >= MAX_KEYS) prune();
      store.set(key, { status: res.statusCode, body, expiresAt: Date.now() + TTL_MS });
      return originalJson(body);
    };

    next();
  };
}
