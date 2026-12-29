import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";

describe("Settings & Account APIs", () => {
  it("updates settings, profile name, password, and exports JSON/CSV", async () => {
    const users = new Map<
      string,
      {
        id: string;
        email: string;
        passwordHash: string | null;
        name: string;
        timezone: string;
        avatarUrl: string | null;
        dailyFocusGoalMin: number;
        pomoFocusMin: number;
        pomoShortBreakMin: number;
        pomoLongBreakMin: number;
        storageUsedBytes: bigint;
        createdAt: Date;
      }
    >();
    const sessions = new Map<
      string,
      { id: string; userId: string; tokenHash: string; expiresAt: Date }
    >();

    const prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          const u = where.id
            ? users.get(where.id)
            : Array.from(users.values()).find((x) => x.email === where.email);
          return u ? { ...u, oauthAccounts: [] } : null;
        }),
        create: vi.fn(
          async ({
            data,
          }: {
            data: { email: string; passwordHash: string | null; name: string; timezone?: string };
          }) => {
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
          },
        ),
        update: vi.fn(
          async ({
            where,
            data,
            select,
          }: {
            where: { id: string };
            data: Record<string, unknown>;
            select?: Record<string, boolean>;
          }) => {
            const u = users.get(where.id)!;
            Object.assign(u, data);
            if (select) {
              const out: Record<string, unknown> = {};
              for (const [k, include] of Object.entries(select)) {
                if (include) out[k] = (u as Record<string, unknown>)[k];
              }
              return out;
            }
            return { ...u, oauthAccounts: [] };
          },
        ),
      },
      userSession: {
        create: vi.fn(
          async ({ data }: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
            const s = { id: crypto.randomUUID(), ...data };
            sessions.set(s.tokenHash, s);
            return s;
          },
        ),
        findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => {
          const s = sessions.get(where.tokenHash);
          if (!s) return null;
          const u = users.get(s.userId);
          return u ? { ...s, user: { id: u.id, email: u.email, name: u.name, timezone: u.timezone } } : null;
        }),
        deleteMany: vi.fn(),
      },
      category: { findMany: vi.fn().mockResolvedValue([]) },
      calendarTask: { findMany: vi.fn().mockResolvedValue([]) },
      focusSession: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "s-1",
            calendarTaskId: null,
            categoryId: null,
            mode: "pomodoro",
            status: "completed",
            plannedDurationSec: 1500,
            actualDurationSec: 1500,
            startedAt: new Date("2026-12-28T09:00:00.000Z"),
            endedAt: new Date("2026-12-28T09:25:00.000Z"),
          },
        ]),
      },
      thoughtNote: { findMany: vi.fn().mockResolvedValue([]) },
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
      email: "me@example.com",
      password: "oldpassword123",
      name: "Initial Name",
    });

    const settings = await agent.patch("/api/settings").send({
      pomoFocusMin: 50,
      dailyFocusGoalMin: 180,
      timezone: "Africa/Addis_Ababa",
    });
    expect(settings.status).toBe(200);
    expect(settings.body.settings.pomoFocusMin).toBe(50);
    expect(settings.body.settings.dailyFocusGoalMin).toBe(180);

    const profile = await agent.patch("/api/auth/profile").send({ name: "Leul" });
    expect(profile.status).toBe(200);
    expect(profile.body.user.name).toBe("Leul");

    const badPw = await agent.patch("/api/auth/password").send({
      currentPassword: "wrongpassword",
      newPassword: "newpassword123",
    });
    expect(badPw.status).toBe(401);

    const goodPw = await agent.patch("/api/auth/password").send({
      currentPassword: "oldpassword123",
      newPassword: "newpassword123",
    });
    expect(goodPw.status).toBe(204);

    const jsonExp = await agent.get("/api/settings/export?format=json");
    expect(jsonExp.status).toBe(200);
    expect(jsonExp.headers["content-type"]).toContain("application/json");
    const parsed = JSON.parse(jsonExp.text) as { focusSessions: unknown[] };
    expect(parsed.focusSessions).toHaveLength(1);

    const csvExp = await agent.get("/api/settings/export?format=csv");
    expect(csvExp.status).toBe(200);
    expect(csvExp.text).toContain("id,mode,status,planned_duration_sec");
    expect(csvExp.text).toContain("s-1,pomodoro,completed,1500,1500");
  });
});
