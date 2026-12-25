import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";

interface DailyStatRow {
  userId: string;
  localDate: string;
  categoryKey: string;
  categoryId: string | null;
  totalFocusSec: number;
  sessionCount: number;
  completedCount: number;
}

function createSessionsPrismaMock() {
  const users = new Map<string, { id: string; email: string; passwordHash: string | null; name: string; timezone: string; avatarUrl: string | null; dailyFocusGoalMin: number; pomoFocusMin: number; pomoShortBreakMin: number; pomoLongBreakMin: number; storageUsedBytes: bigint; createdAt: Date }>();
  const userSessions = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date }>();
  const tasks = new Map<string, { id: string; userId: string; categoryId: string | null }>();
  const categories = new Map<string, { id: string; userId: string }>();
  const focusSessions = new Map<string, Record<string, unknown>>();
  const dailyStats = new Map<string, DailyStatRow>();

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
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
          dailyFocusGoalMin: 120,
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
        userSessions.set(s.tokenHash, s);
        return s;
      }),
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const s = userSessions.get(where.tokenHash);
        if (!s) return null;
        const u = users.get(s.userId);
        if (!u) return null;
        return { ...s, user: { id: u.id, email: u.email, name: u.name, timezone: u.timezone } };
      }),
      deleteMany: vi.fn(),
    },
    calendarTask: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const t = tasks.get(where.id);
        return t && t.userId === where.userId ? t : null;
      }),
    },
    category: {
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const c = categories.get(where.id);
        return c && c.userId === where.userId ? c : null;
      }),
    },
    focusSession: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => focusSessions.get(where.id) ?? null),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const id = data.id as string;
        if (focusSessions.has(id)) {
          const err = new Error("Unique constraint failed") as Error & { code: string };
          err.code = "P2002";
          throw err;
        }
        focusSessions.set(id, data);
        return data;
      }),
    },
    dailyFocusStats: {
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { userId_localDate_categoryKey: { userId: string; localDate: Date; categoryKey: string } };
          create: { userId: string; localDate: Date; categoryKey: string; categoryId: string | null; totalFocusSec: number; sessionCount: number; completedCount: number };
          update: { totalFocusSec: { increment: number }; sessionCount: { increment: number }; completedCount: { increment: number } };
        }) => {
          const k = where.userId_localDate_categoryKey;
          const dateStr = k.localDate.toISOString().slice(0, 10);
          const key = `${k.userId}|${dateStr}|${k.categoryKey}`;
          const existing = dailyStats.get(key);
          if (existing) {
            existing.totalFocusSec += update.totalFocusSec.increment;
            existing.sessionCount += update.sessionCount.increment;
            existing.completedCount += update.completedCount.increment;
            return existing;
          }
          const row: DailyStatRow = {
            userId: create.userId,
            localDate: dateStr,
            categoryKey: create.categoryKey,
            categoryId: create.categoryId,
            totalFocusSec: create.totalFocusSec,
            sessionCount: create.sessionCount,
            completedCount: create.completedCount,
          };
          dailyStats.set(key, row);
          return row;
        },
      ),
    },
  };

  return { prisma: prisma as unknown as PrismaClient, tasks, categories, dailyStats };
}

const testEnv: AppEnv = {
  NODE_ENV: "test",
  API_PORT: 4000,
  WEB_ORIGIN: "http://localhost:5173",
  API_PUBLIC_URL: "http://localhost:4000",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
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

describe("POST /api/sessions", () => {
  let mock: ReturnType<typeof createSessionsPrismaMock>;

  beforeEach(() => {
    mock = createSessionsPrismaMock();
  });

  it("logs a session idempotently and splits midnight-crossing time into daily_focus_stats", async () => {
    const app = createApp({
      prisma: mock.prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    // Requires auth
    const unauth = await agent.post("/api/sessions").send({
      id: crypto.randomUUID(),
      mode: "pomodoro",
      status: "completed",
      actualDurationSec: 1500,
      startedAt: "2026-12-24T10:00:00.000Z",
      endedAt: "2026-12-24T10:25:00.000Z",
    });
    expect(unauth.status).toBe(401);

    await agent.post("/api/auth/register").send({
      email: "focus@example.com",
      password: "strongpassword123",
      name: "Focus User",
      timezone: "Africa/Addis_Ababa", // UTC+3
    });

    // 20:45Z = 23:45 EAT (Dec 24), 21:30Z = 00:30 EAT (Dec 25) -> 15m + 30m split
    const sessionId = crypto.randomUUID();
    const payload = {
      id: sessionId,
      mode: "countdown",
      status: "completed",
      plannedDurationSec: 2700,
      actualDurationSec: 2700,
      startedAt: "2026-12-24T20:45:00.000Z",
      endedAt: "2026-12-24T21:30:00.000Z",
    };

    const first = await agent.post("/api/sessions").send(payload);
    expect(first.status).toBe(201);
    expect(first.body.duplicate).toBe(false);

    const rows = Array.from(mock.dailyStats.values()).sort((a, b) =>
      a.localDate.localeCompare(b.localDate),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]!.localDate).toBe("2026-12-24");
    expect(rows[0]!.totalFocusSec).toBeCloseTo(900, -1);
    expect(rows[1]!.localDate).toBe("2026-12-25");
    expect(rows[1]!.totalFocusSec).toBeCloseTo(1800, -1);

    // Retry with identical client UUID must NOT double-count daily_focus_stats
    const retry = await agent.post("/api/sessions").send(payload);
    expect(retry.status).toBe(200);
    expect(retry.body.duplicate).toBe(true);
    expect(rows[0]!.sessionCount).toBe(1);
    expect(rows[1]!.sessionCount).toBe(1);
  });

  it("rejects linking a calendar task owned by another user", async () => {
    const app = createApp({
      prisma: mock.prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "user1@example.com",
      password: "strongpassword123",
      name: "User 1",
    });

    const foreignTaskId = crypto.randomUUID();
    mock.tasks.set(foreignTaskId, {
      id: foreignTaskId,
      userId: crypto.randomUUID(),
      categoryId: null,
    });

    const res = await agent.post("/api/sessions").send({
      id: crypto.randomUUID(),
      calendarTaskId: foreignTaskId,
      mode: "pomodoro",
      status: "completed",
      actualDurationSec: 1500,
      startedAt: "2026-12-24T10:00:00.000Z",
      endedAt: "2026-12-24T10:25:00.000Z",
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("CALENDAR_TASK_NOT_FOUND");
  });
});
