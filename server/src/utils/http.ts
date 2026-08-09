import type { Response } from "express";

export function send(res: Response, data: unknown): void {
  res.json({ data });
}
