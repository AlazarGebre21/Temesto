import { Router, type RequestHandler } from "express";
import { z } from "zod";
import {
  createPlannerBoardSchema,
  saveExcalidrawSceneSchema,
  updatePlannerBoardSchema,
} from "@temesto/shared";
import type { PlannerBoardsService } from "./plannerBoards.service.js";

export function createPlannerBoardsRouter(
  service: PlannerBoardsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const boards = await service.listOrSeed(req.user!.id);
    res.status(200).json({ boards });
  });

  router.get("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const board = await service.getById(req.user!.id, id);
    res.status(200).json({ board });
  });

  router.post("/", requireAuth, async (req, res) => {
    const input = createPlannerBoardSchema.parse(req.body);
    const board = await service.create(req.user!.id, input.title);
    res.status(201).json({ board });
  });

  router.patch("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = updatePlannerBoardSchema.parse(req.body);
    const board = await service.rename(req.user!.id, id, input.title);
    res.status(200).json({ board });
  });

  router.put("/:id/scene", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = saveExcalidrawSceneSchema.parse(req.body);
    const board = await service.saveScene(
      req.user!.id,
      id,
      input.expectedVersion,
      input.scene,
    );
    res.status(200).json({ board });
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await service.remove(req.user!.id, id);
    res.status(204).send();
  });

  return router;
}
