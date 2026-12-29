import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import type { PrismaClient } from "@prisma/client";
import type { AppEnv } from "./config/env.js";
import { logger } from "./lib/logger.js";
import type { StorageAdapter } from "./lib/storage.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { createRequireAuth } from "./middleware/requireAuth.js";
import {
  AuthService,
  createGoogleOAuthClient,
  type GoogleOAuthClient,
} from "./modules/auth/auth.service.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { SessionsService } from "./modules/sessions/sessions.service.js";
import { createSessionsRouter } from "./modules/sessions/sessions.routes.js";
import { CategoriesService } from "./modules/categories/categories.service.js";
import { createCategoriesRouter } from "./modules/categories/categories.routes.js";
import { CalendarTasksService } from "./modules/calendarTasks/calendarTasks.service.js";
import { createCalendarTasksRouter } from "./modules/calendarTasks/calendarTasks.routes.js";
import { MusicService } from "./modules/music/music.service.js";
import { createMusicRouter } from "./modules/music/music.routes.js";
import { ThoughtsService } from "./modules/thoughts/thoughts.service.js";
import { createThoughtsRouter } from "./modules/thoughts/thoughts.routes.js";
import { PlannerBoardsService } from "./modules/planner/plannerBoards.service.js";
import { createPlannerBoardsRouter } from "./modules/planner/plannerBoards.routes.js";
import { AnalyticsService } from "./modules/analytics/analytics.service.js";
import { createAnalyticsRouter } from "./modules/analytics/analytics.routes.js";
import { SettingsService } from "./modules/settings/settings.service.js";
import { createSettingsRouter } from "./modules/settings/settings.routes.js";

export interface AppDependencies {
  prisma: PrismaClient;
  env: AppEnv;
  storage: StorageAdapter;
  googleClient?: GoogleOAuthClient | null;
}

export function createApp(deps: AppDependencies) {
  const { prisma, env } = deps;
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "6mb" })); // Supports up to ~5MB planner board payloads
  app.use(pinoHttp({ logger }));

  // Liveness probe (no DB check)
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "ok", service: "temesto-api" });
  });

  // Readiness probe (verifies PostgreSQL connectivity)
  app.get("/readyz", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({ status: "ready", db: "ok" });
    } catch {
      res.status(503).json({ status: "not_ready", db: "unavailable" });
    }
  });

  const requireAuth = createRequireAuth(prisma, env);
  const googleClient =
    deps.googleClient !== undefined ? deps.googleClient : createGoogleOAuthClient(env);
  const authService = new AuthService(prisma, env, googleClient);

  app.use("/api/auth", createAuthRouter(authService, requireAuth, env));

  const sessionsService = new SessionsService(prisma);
  app.use("/api/sessions", createSessionsRouter(sessionsService, requireAuth));

  const categoriesService = new CategoriesService(prisma);
  app.use("/api/categories", createCategoriesRouter(categoriesService, requireAuth));

  const calendarTasksService = new CalendarTasksService(prisma);
  app.use("/api/calendar-tasks", createCalendarTasksRouter(calendarTasksService, requireAuth));

  const musicService = new MusicService(prisma, deps.storage, env);
  app.use("/api/music", createMusicRouter(musicService, requireAuth, env));

  const thoughtsService = new ThoughtsService(prisma);
  app.use("/api/thoughts", createThoughtsRouter(thoughtsService, requireAuth));

  const plannerBoardsService = new PlannerBoardsService(prisma);
  app.use("/api/planner-boards", createPlannerBoardsRouter(plannerBoardsService, requireAuth));

  const analyticsService = new AnalyticsService(prisma);
  app.use("/api/analytics", createAnalyticsRouter(analyticsService, requireAuth));

  const settingsService = new SettingsService(prisma);
  app.use("/api/settings", createSettingsRouter(settingsService, requireAuth));

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  app.use(errorHandler);
  return app;
}
