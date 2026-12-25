import { Router, type RequestHandler } from "express";
import multer from "multer";
import { z } from "zod";
import { createYouTubeTrackSchema } from "@temesto/shared";
import type { AppEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import type { MusicService } from "./music.service.js";

export function createMusicRouter(
  musicService: MusicService,
  requireAuth: RequestHandler,
  env: AppEnv,
): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env.MAX_AUDIO_UPLOAD_BYTES },
  });

  router.get("/", requireAuth, async (req, res) => {
    const tracks = await musicService.listTracks(req.user!.id);
    res.status(200).json({ tracks });
  });

  router.post("/youtube", requireAuth, async (req, res) => {
    const input = createYouTubeTrackSchema.parse(req.body);
    const track = await musicService.addYouTubeTrack(req.user!.id, input);
    res.status(201).json({ track });
  });

  router.post("/upload", requireAuth, upload.single("audio"), async (req, res) => {
    if (!req.file) {
      throw new AppError(400, "MISSING_FILE", "Please attach an audio file under field 'audio'");
    }
    const title = typeof req.body?.title === "string" ? req.body.title : undefined;
    const track = await musicService.uploadAudioTrack(req.user!.id, req.file, title);
    res.status(201).json({ track });
  });

  router.get("/:id/stream", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await musicService.openTrackStream(
      req.user!.id,
      id,
      req.headers.range,
    );

    const chunkLength = result.end - result.start + 1;
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", result.mimeType);
    res.setHeader("Content-Length", String(chunkLength));

    if (result.isPartial) {
      res.setHeader("Content-Range", `bytes ${result.start}-${result.end}/${result.totalSize}`);
      res.status(206);
    } else {
      res.status(200);
    }

    result.stream.pipe(res);
  });

  router.delete("/:id", requireAuth, async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await musicService.deleteTrack(req.user!.id, id);
    res.status(204).send();
  });

  return router;
}
