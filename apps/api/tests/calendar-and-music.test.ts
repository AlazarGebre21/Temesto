import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";

function makeTinyWav(): Buffer {
  const b = Buffer.alloc(44 + 8);
  b.write("RIFF", 0);
  b.writeUInt32LE(44, 4);
  b.write("WAVE", 8);
  b.write("fmt ", 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(22050, 24);
  b.writeUInt32LE(44100, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(8, 40);
  return b;
}

function createPhase2PrismaMock() {
  const users = new Map<string, { id: string; email: string; passwordHash: string | null; name: string; timezone: string; avatarUrl: string | null; dailyFocusGoalMin: number; pomoFocusMin: number; pomoShortBreakMin: number; pomoLongBreakMin: number; storageUsedBytes: bigint; createdAt: Date }>();
  const userSessions = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date }>();
  const categories = new Map<string, { id: string; userId: string; name: string; color: string; isArchived: boolean; createdAt: Date }>();
  const tasks = new Map<string, { id: string; userId: string; categoryId: string | null; title: string; notes: string | null; scheduledDate: Date; startTime: string | null; allocatedMin: number; status: "planned" | "completed" | "skipped"; createdAt: Date }>();
  const tracks = new Map<string, { id: string; userId: string | null; title: string; sourceType: "default" | "upload" | "youtube"; storageKey: string | null; mimeType: string | null; fileSizeBytes: number | null; youtubeVideoId: string | null; createdAt: Date }>();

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
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: { storageUsedBytes?: { increment?: bigint; decrement?: bigint } } }) => {
        const u = users.get(where.id)!;
        if (data.storageUsedBytes?.increment) u.storageUsedBytes += data.storageUsedBytes.increment;
        if (data.storageUsedBytes?.decrement) u.storageUsedBytes -= data.storageUsedBytes.decrement;
        return u;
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
    category: {
      count: vi.fn(async ({ where }: { where: { userId: string } }) =>
        Array.from(categories.values()).filter((c) => c.userId === where.userId).length,
      ),
      findMany: vi.fn(async ({ where }: { where: { userId: string; isArchived?: boolean } }) =>
        Array.from(categories.values())
          .filter((c) => c.userId === where.userId && (where.isArchived === undefined || c.isArchived === where.isArchived)),
      ),
      createMany: vi.fn(async ({ data }: { data: Array<{ userId: string; name: string; color: string }> }) => {
        for (const item of data) {
          const c = { id: crypto.randomUUID(), userId: item.userId, name: item.name, color: item.color, isArchived: false, createdAt: new Date() };
          categories.set(c.id, c);
        }
      }),
      findFirst: vi.fn(async ({ where }: { where: { id?: string; userId: string; name?: string } }) =>
        Array.from(categories.values()).find(
          (c) =>
            c.userId === where.userId &&
            (where.id === undefined || c.id === where.id) &&
            (where.name === undefined || c.name === where.name),
        ) ?? null,
      ),
    },
    calendarTask: {
      findMany: vi.fn(async ({ where }: { where: { userId: string; scheduledDate: { gte: Date; lte: Date } } }) =>
        Array.from(tasks.values())
          .filter(
            (t) =>
              t.userId === where.userId &&
              t.scheduledDate >= where.scheduledDate.gte &&
              t.scheduledDate <= where.scheduledDate.lte,
          )
          .map((t) => ({ ...t, category: t.categoryId ? categories.get(t.categoryId) ?? null : null })),
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const t = tasks.get(where.id);
        if (!t || t.userId !== where.userId) return null;
        return { ...t, category: t.categoryId ? categories.get(t.categoryId) ?? null : null };
      }),
      create: vi.fn(async ({ data }: { data: { userId: string; title: string; categoryId: string | null; notes: string | null; scheduledDate: Date; startTime: string | null; allocatedMin: number; status: "planned" | "completed" | "skipped" } }) => {
        const t = { id: crypto.randomUUID(), ...data, createdAt: new Date() };
        tasks.set(t.id, t);
        return { ...t, category: t.categoryId ? categories.get(t.categoryId) ?? null : null };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<{ title: string; status: "planned" | "completed" | "skipped" }> }) => {
        const t = tasks.get(where.id)!;
        Object.assign(t, data);
        return { ...t, category: t.categoryId ? categories.get(t.categoryId) ?? null : null };
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        tasks.delete(where.id);
      }),
    },
    focusSession: {
      groupBy: vi.fn().mockResolvedValue([]),
      aggregate: vi.fn().mockResolvedValue({ _sum: { actualDurationSec: 900 } }),
    },
    musicTrack: {
      findMany: vi.fn(async ({ where }: { where: { OR: Array<{ userId: string | null; sourceType?: string }> } }) =>
        Array.from(tracks.values()).filter((tr) =>
          where.OR.some((cond) =>
            cond.userId === null
              ? tr.userId === null && tr.sourceType === cond.sourceType
              : tr.userId === cond.userId,
          ),
        ),
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId?: string; OR?: Array<{ userId: string | null; sourceType?: string }> } }) => {
        const tr = tracks.get(where.id);
        if (!tr) return null;
        if (where.userId && tr.userId !== where.userId) return null;
        return tr;
      }),
      create: vi.fn(async ({ data }: { data: { userId: string | null; title: string; sourceType: "default" | "upload" | "youtube"; storageKey?: string; mimeType?: string; fileSizeBytes?: number; youtubeVideoId?: string } }) => {
        const tr = {
          id: crypto.randomUUID(),
          userId: data.userId,
          title: data.title,
          sourceType: data.sourceType,
          storageKey: data.storageKey ?? null,
          mimeType: data.mimeType ?? null,
          fileSizeBytes: data.fileSizeBytes ?? null,
          youtubeVideoId: data.youtubeVideoId ?? null,
          createdAt: new Date(),
        };
        tracks.set(tr.id, tr);
        return tr;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        tracks.delete(where.id);
      }),
    },
  };

  return prisma as unknown as PrismaClient;
}

describe("Phase 2 APIs: Categories, Calendar Tasks, and Music", () => {
  let tmpDir: string;
  let env: AppEnv;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "temesto-p2-"));
    env = {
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
      LOCAL_STORAGE_DIR: tmpDir,
      MAX_AUDIO_UPLOAD_BYTES: 30 * 1024 * 1024,
      USER_STORAGE_QUOTA_BYTES: 200 * 1024 * 1024,
    };
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("auto-seeds 4 default categories and handles Calendar Task CRUD", async () => {
    const app = createApp({
      prisma: createPhase2PrismaMock(),
      env,
      storage: new LocalDiskStorageAdapter(tmpDir),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "planner@example.com",
      password: "strongpassword123",
      name: "Planner",
    });

    const cats = await agent.get("/api/categories");
    expect(cats.status).toBe(200);
    expect(cats.body.categories).toHaveLength(4);
    const designId = cats.body.categories[0].id as string;

    const created = await agent.post("/api/calendar-tasks").send({
      title: "Design system",
      categoryId: designId,
      scheduledDate: "2026-12-25",
      startTime: "09:00",
      allocatedMin: 90,
      notes: "Token names",
    });
    expect(created.status).toBe(201);
    const taskId = created.body.task.id as string;

    const range = await agent.get("/api/calendar-tasks?from=2026-12-01&to=2026-12-31");
    expect(range.status).toBe(200);
    expect(range.body.tasks).toHaveLength(1);
    expect(range.body.tasks[0].title).toBe("Design system");

    const updated = await agent.patch(`/api/calendar-tasks/${taskId}`).send({ status: "completed" });
    expect(updated.status).toBe(200);
    expect(updated.body.task.status).toBe("completed");
    expect(updated.body.task.loggedFocusSec).toBe(900);

    const del = await agent.delete(`/api/calendar-tasks/${taskId}`);
    expect(del.status).toBe(204);
  });

  it("validates audio uploads, serves HTTP 206 Range streams, and validates YouTube URLs", async () => {
    const app = createApp({
      prisma: createPhase2PrismaMock(),
      env,
      storage: new LocalDiskStorageAdapter(tmpDir),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "music@example.com",
      password: "strongpassword123",
      name: "Music",
    });

    // Rejects invalid YouTube URL
    const badYt = await agent.post("/api/music/youtube").send({ url: "https://evil.com/fake" });
    expect(badYt.status).toBe(400);

    // Accepts valid YouTube URL
    const goodYt = await agent
      .post("/api/music/youtube")
      .send({ url: "https://youtu.be/jfKfPfyJRdk", title: "Lofi Beats" });
    expect(goodYt.status).toBe(201);
    expect(goodYt.body.track.youtubeVideoId).toBe("jfKfPfyJRdk");

    // Rejects spoofed file whose magic bytes are not audio
    const spoofed = await agent
      .post("/api/music/upload")
      .attach("audio", Buffer.from("<html>not audio</html>"), {
        filename: "fake.wav",
        contentType: "audio/wav",
      });
    expect(spoofed.status).toBe(400);
    expect(spoofed.body.error.code).toBe("INVALID_AUDIO_FILE");

    // Accepts genuine WAV upload and serves 206 Partial Content
    const uploaded = await agent
      .post("/api/music/upload")
      .attach("audio", makeTinyWav(), {
        filename: "rain.wav",
        contentType: "audio/wav",
      });
    expect(uploaded.status).toBe(201);
    const trackId = uploaded.body.track.id as string;

    const streamRes = await agent
      .get(`/api/music/${trackId}/stream`)
      .set("Range", "bytes=0-11");
    expect(streamRes.status).toBe(206);
    expect(streamRes.headers["content-range"]).toMatch(/^bytes 0-11\/52$/);
  });
});
