import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";
import { computeStreaks } from "../src/modules/analytics/analytics.service.js";

describe("computeStreaks", () => {
  it("calculates current and best streaks accurately against daily goal", () => {
    const map = new Map<string, number>([
      ["2026-12-20", 7200],
      ["2026-12-21", 7200],
      ["2026-12-22", 7200],
      ["2026-12-23", 7200], // best run = 4
      ["2026-12-27", 8000],
      ["2026-12-28", 7500],
      ["2026-12-29", 3600], // today in-progress (< 7200), streak carries from yesterday = 2
    ]);

    const res = computeStreaks(map, "2026-12-29", 7200);
    expect(res.currentStreakDays).toBe(2);
    expect(res.bestStreakDays).toBe(4);
  });
});

describe("GET /api/analytics/overview", () => {
  it("aggregates rollups, planned vs actual, categories, peak focus, and 365-day grid", async () => {
    const users = new Map<string, { id: string; email: string; passwordHash: string | null; name: string; timezone: string; avatarUrl: string | null; dailyFocusGoalMin: number; pomoFocusMin: number; pomoShortBreakMin: number; pomoLongBreakMin: number; storageUsedBytes: bigint; createdAt: Date }>();
    const sessions = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date }>();

    const catDesign = { id: "11111111-1111-4111-8111-111111111111", name: "Design", color: "#7fd493" };
    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          const u = where.id
            ? users.get(where.id)
            : Array.from(users.values()).find((x) => x.email === where.email);
          return u ? { ...u, oauthAccounts: [] } : null;
        }),
        create: vi.fn(async ({ data }: { data: { email: string; passwordHash: string | null; name: string; timezone?: string } }) => {
          const u = {
            id: crypto.randomUUID(),
            email: data.email,
            passwordHash: data.passwordHash,
            name: data.name,
            avatarUrl: null,
            dailyFocusGoalMin: 60,
            pomoFocusMin: 25,
            pomoShortBreakMin: 5,
            pomoLongBreakMin: 15,
            timezone: data.timezone ?? "UTC",
            storageUsedBytes: 0n,
            createdAt: new Date(),
          };
          users.set(u.id, u);
          return { ...u, oauthAccounts: [] };
        }),
      },
      userSession: {
        create: vi.fn(async ({ data }: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
          const s = { id: crypto.randomUUID(), ...data };
          sessions.set(s.tokenHash, s);
          return s;
        }),
        findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
          const s = sessions.get(where.tokenHash);
          if (!s) return null;
          const u = users.get(s.userId);
          return u ? { ...s, user: { id: u.id, email: u.email, name: u.name, timezone: u.timezone } } : null;
        }),
        deleteMany: vi.fn(),
      },
      dailyFocusStats: {
        findMany: vi.fn().mockResolvedValue([
          {
            localDate: new Date("2026-12-28T00:00:00.000Z"),
            categoryKey: catDesign.id,
            categoryId: catDesign.id,
            totalFocusSec: 5400,
            sessionCount: 2,
            completedCount: 2,
          },
          {
            localDate: new Date("2026-12-27T00:00:00.000Z"),
            categoryKey: "__none__",
            categoryId: null,
            totalFocusSec: 1800,
            sessionCount: 1,
            completedCount: 0,
          },
          // Previous period row for delta calculation
          {
            localDate: new Date("2026-12-25T00:00:00.000Z"),
            categoryKey: catDesign.id,
            categoryId: catDesign.id,
            totalFocusSec: 3600,
            sessionCount: 1,
            completedCount: 1,
          },
        ]),
      },
      category: {
        findMany: vi.fn().mockResolvedValue([catDesign]),
      },
      calendarTask: {
        findMany: vi.fn().mockResolvedValue([
          { scheduledDate: new Date("2026-12-28T00:00:00.000Z"), allocatedMin: 120 },
        ]),
      },
      focusSession: {
        findMany: vi.fn().mockResolvedValue([
          { startedAt: new Date("2026-12-28T09:00:00.000Z"), actualDurationSec: 5400 },
        ]),
      },
    } as unknown as PrismaClient;

    const env: AppEnv = {
      NODE_ENV: "test",
      API_PORT: 4000,
      WEB_ORIGIN: "http://localhost:3000",
      API_PUBLIC_URL: "http://localhost:4000",
      DATABASE_URL: "postgresql://test:test@localhost:55432/test",
      SESSION_COOKIE_NAME: "temesto_session",
      SESSION_TTL_DAYS: 30,
      SESSION_SECRET: "test-secret-at-least-32-chars-long!",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      GOOGLE_REDIRECT_URI: "http://localhost:4000/api/auth/google/callback",
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_DIR: "./uploads-test",
      MAX_AUDIO_UPLOAD_BYTES: 30 * 1024 * 1024,
      USER_STORAGE_QUOTA_BYTES: 200 * 1024 * 1024,
    };

    const app = createApp({
      prisma,
      env,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "stats@example.com",
      password: "strongpassword123",
      name: "Stats",
      timezone: "UTC",
    });

    const res = await agent.get("/api/analytics/overview?from=2026-12-27&to=2026-12-29");
    expect(res.status).toBe(200);
    expect(res.body.kpis.totalFocusSec).toBe(7200);
    expect(res.body.kpis.previousPeriodFocusSec).toBe(3600);
    expect(res.body.kpis.deltaFocusSec).toBe(3600);
    expect(res.body.kpis.completionRatePct).toBe(67); // 2/3 completed
    expect(res.body.categoryBreakdown).toHaveLength(2);
    expect(res.body.categoryBreakdown[0].name).toBe("Design");
    expect(res.body.categoryBreakdown[0].sharePct).toBe(75);
    expect(res.body.consistencyGrid).toHaveLength(365);
    expect(res.body.plannedVsActual).toHaveLength(3);
    expect(res.body.plannedVsActual[1].plannedSec).toBe(7200);
    expect(res.body.plannedVsActual[1].actualSec).toBe(5400);
  });
});
