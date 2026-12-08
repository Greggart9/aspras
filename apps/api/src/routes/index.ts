import { Router } from "express";
import { env } from "../config/env";
import { prisma } from "../config/database";
import { intelligenceHealth } from "../integrations/intelligence.client";

export const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "ok",
    service: "aspras-api",
    environment: env.NODE_ENV,
    timestamp: new Date().toISOString()
  });
});

router.get("/ready", async (_req, res) => {
  const [databaseCheck, intelligenceCheck] = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    intelligenceHealth()
  ]);

  const database = databaseCheck.status === "fulfilled";
  const intelligence = intelligenceCheck.status === "fulfilled";
  const ready = database && intelligence;

  res.status(ready ? 200 : 503).json({
    success: ready,
    status: ready ? "ready" : "degraded",
    service: "aspras-api",
    database,
    intelligence,
    checks: {
      database: { status: database ? "up" : "down" },
      intelligence: { status: intelligence ? "up" : "down" }
    },
    timestamp: new Date().toISOString()
  });
});
