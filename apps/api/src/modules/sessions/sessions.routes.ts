import { Router, type RequestHandler } from "express";
import { createFocusSessionSchema } from "@temesto/shared";
import type { SessionsService } from "./sessions.service.js";

export function createSessionsRouter(
  sessionsService: SessionsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.post("/", requireAuth, async (req, res) => {
    const input = createFocusSessionSchema.parse(req.body);
    const { session, duplicate } = await sessionsService.createSession(
      req.user!.id,
      req.user!.timezone,
      input,
    );
    res.status(duplicate ? 200 : 201).json({ session, duplicate });
  });

  return router;
}
