import { Router } from "express";
import { prisma } from "../prisma/client.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  let db = "up";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = "down";
  }
  res.json({ status: db === "up" ? "ok" : "degraded", db, time: new Date().toISOString() });
});
