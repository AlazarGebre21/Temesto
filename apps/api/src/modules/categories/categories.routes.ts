import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { createCategorySchema } from "@temesto/shared";
import type { CategoriesService } from "./categories.service.js";

const updateCategorySchema = createCategorySchema.partial().extend({
  isArchived: z.boolean().optional(),
});

export function createCategoriesRouter(
  categoriesService: CategoriesService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  router.get("/", requireAuth, async (req, res) => {
    const categories = await categoriesService.listOrSeed(req.user!.id);
    res.status(200).json({ categories });
  });

  router.post("/", requireAuth, async (req, res) => {
    const input = createCategorySchema.parse(req.body);
    const category = await categoriesService.create(req.user!.id, input);
    res.status(201).json({ category });
  });

  router.patch("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const input = updateCategorySchema.parse(req.body);
    const category = await categoriesService.update(req.user!.id, id, input);
    res.status(200).json({ category });
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await categoriesService.remove(req.user!.id, id);
    res.status(204).send();
  });

  return router;
}
