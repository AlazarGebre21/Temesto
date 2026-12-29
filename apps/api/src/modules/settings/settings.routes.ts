import { Router, type RequestHandler } from "express";
import { updateSettingsSchema } from "@temesto/shared";
import type { SettingsService } from "./settings.service.js";

export function createSettingsRouter(
  service: SettingsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const settings = await service.getSettings(req.user!.id);
    res.status(200).json({ settings });
  });

  router.patch("/", requireAuth, async (req, res) => {
    const input = updateSettingsSchema.parse(req.body);
    const settings = await service.updateSettings(req.user!.id, input);
    res.status(200).json({ settings });
  });

  router.get("/export", requireAuth, async (req, res) => {
    const format = req.query.format === "csv" ? "csv" : "json";
    if (format === "csv") {
      const csv = await service.exportSessionsCsv(req.user!.id);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="temesto-focus-sessions.csv"');
      res.status(200).send(csv);
      return;
    }

    const payload = await service.exportData(req.user!.id);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="temesto-backup.json"');
    res.status(200).send(JSON.stringify(payload, null, 2));
  });

  return router;
}
