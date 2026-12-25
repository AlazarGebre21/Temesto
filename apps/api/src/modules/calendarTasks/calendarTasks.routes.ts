import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  createCalendarTaskSchema,
  dateStringSchema,
  updateCalendarTaskSchema,
} from "@temesto/shared";
import { AppError } from "../../lib/errors.js";
import type { CalendarTasksService } from "./calendarTasks.service.js";

const rangeQuerySchema = z.object({
  from: dateStringSchema,
  to: dateStringSchema,
});

export function createCalendarTasksRouter(
  service: CalendarTasksService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const { from, to } = rangeQuerySchema.parse(req.query);
    if (to < from) {
      throw new AppError(400, "INVALID_DATE_RANGE", "'to' date must be on or after 'from' date");
    }
    const tasks = await service.listInRange(req.user!.id, from, to);
    res.status(200).json({ tasks });
  });

  router.get("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const task = await service.getById(req.user!.id, id);
    res.status(200).json({ task });
  });

  router.post("/", requireAuth, async (req, res) => {
    const input = createCalendarTaskSchema.parse(req.body);
    const task = await service.create(req.user!.id, input);
    res.status(201).json({ task });
  });

  router.patch("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = updateCalendarTaskSchema.parse(req.body);
    const task = await service.update(req.user!.id, id, input);
    res.status(200).json({ task });
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await service.remove(req.user!.id, id);
    res.status(204).send();
  });

  return router;
}
