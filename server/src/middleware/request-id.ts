import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";

/**
 * Assigns a request id and logs every request with the originating IP.
 * The id is echoed back in the response header for traceability.
 */
export const requestLogger: RequestHandler = (req, res, next) => {
  const id = randomUUID();
  res.setHeader("x-request-id", id);
  const start = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - start;
    console.log(`[${id}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms ip=${req.ip}`);
  });
  next();
};
