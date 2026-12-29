import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { dateStringSchema } from "@temesto/shared";
import { AppError } from "../../lib/errors.js";
import type { AnalyticsService } from "./analytics.service.js";

const overviewQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
});

export function createAnalyticsRouter(
  service: AnalyticsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/overview", requireAuth, async (req, res) => {
    const { from, to } = overviewQuerySchema.parse(req.query);
    if (to < from) {
      throw new AppError(400, "INVALID_DATE_RANGE", "'to' date must be on or after 'from' date");
    }
    const overview = await service.getOverview(req.user!.id, req.user!.timezone, from, to);
    res.status(200).json(overview);
  });

  return router;
}
