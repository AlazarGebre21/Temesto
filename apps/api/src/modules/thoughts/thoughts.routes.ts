import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  createThoughtNoteSchema,
  thoughtStatusSchema,
  updateThoughtNoteSchema,
} from "@temesto/shared";
import type { ThoughtsService } from "./thoughts.service.js";

const listQuerySchema = z.object({
  status: thoughtStatusSchema.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export function createThoughtsRouter(
  service: ThoughtsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const query = listQuerySchema.parse(req.query);
    const result = await service.list(req.user!.id, query);
    res.status(200).json(result);
  });

  router.post("/", requireAuth, async (req, res) => {
    const input = createThoughtNoteSchema.parse(req.body);
    const thought = await service.create(req.user!.id, input.content);
    res.status(201).json({ thought });
  });

  router.patch("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = updateThoughtNoteSchema.parse(req.body);
    const thought = await service.update(req.user!.id, id, input);
    res.status(200).json({ thought });
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await service.remove(req.user!.id, id);
    res.status(204).send();
  });

  return router;
}
