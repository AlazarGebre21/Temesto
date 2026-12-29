import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";

function createPhase3PrismaMock() {
  const users = new Map<string, { id: string; email: string; passwordHash: string | null; name: string; timezone: string; avatarUrl: string | null; dailyFocusGoalMin: number; pomoFocusMin: number; pomoShortBreakMin: number; pomoLongBreakMin: number; storageUsedBytes: bigint; createdAt: Date }>();
  const userSessions = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date }>();
  const thoughts = new Map<string, { id: string; userId: string; content: string; status: "open" | "resolved"; createdAt: Date; resolvedAt: Date | null }>();
  const boards = new Map<string, { id: string; userId: string; title: string; sceneData: unknown; schemaVersion: number; version: number; createdAt: Date; updatedAt: Date }>();

  let tick = 0;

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
    thoughtNote: {
      findMany: vi.fn(async ({ where, take }: { where: { userId: string; status?: "open" | "resolved"; createdAt?: { lt: Date } }; take: number }) =>
        Array.from(thoughts.values())
          .filter(
            (t) =>
              t.userId === where.userId &&
              (!where.status || t.status === where.status) &&
              (!where.createdAt?.lt || t.createdAt < where.createdAt.lt),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take),
      ),
      count: vi.fn(async ({ where }: { where: { userId: string; status?: "open" | "resolved" } }) =>
        Array.from(thoughts.values()).filter(
          (t) => t.userId === where.userId && (!where.status || t.status === where.status),
        ).length,
      ),
      create: vi.fn(async ({ data }: { data: { userId: string; content: string; status: "open" } }) => {
        tick += 1;
        const row = {
          id: crypto.randomUUID(),
          userId: data.userId,
          content: data.content,
          status: data.status,
          createdAt: new Date(1_700_000_000_000 + tick * 1000),
          resolvedAt: null,
        };
        thoughts.set(row.id, row);
        return row;
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const t = thoughts.get(where.id);
        return t && t.userId === where.userId ? t : null;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<{ content: string; status: "open" | "resolved"; resolvedAt: Date | null }> }) => {
        const t = thoughts.get(where.id)!;
        Object.assign(t, data);
        return t;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        thoughts.delete(where.id);
      }),
    },
    plannerBoard: {
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        Array.from(boards.values())
          .filter((b) => b.userId === where.userId)
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map(({ sceneData: _omitted, ...meta }) => meta),
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const b = boards.get(where.id);
        return b && b.userId === where.userId ? b : null;
      }),
      findFirstOrThrow: vi.fn(async ({ where }: { where: { id: string; userId: string } }) => {
        const b = boards.get(where.id);
        if (!b || b.userId !== where.userId) throw new Error("Not found");
        return b;
      }),
      create: vi.fn(async ({ data }: { data: { userId: string; title: string; sceneData: unknown; schemaVersion: number; version: number } }) => {
        const now = new Date();
        const b = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
        boards.set(b.id, b);
        return b;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: { title?: string } }) => {
        const b = boards.get(where.id)!;
        if (data.title !== undefined) b.title = data.title;
        b.updatedAt = new Date();
        return b;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; userId: string; version: number }; data: { sceneData: unknown; schemaVersion: number; version: { increment: number } } }) => {
        const b = boards.get(where.id);
        if (!b || b.userId !== where.userId || b.version !== where.version) {
          return { count: 0 };
        }
        b.sceneData = data.sceneData;
        b.schemaVersion = data.schemaVersion;
        b.version += data.version.increment;
        b.updatedAt = new Date();
        return { count: 1 };
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        boards.delete(where.id);
      }),
    },
  };

  return prisma as unknown as PrismaClient;
}

const testEnv: AppEnv = {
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

describe("Phase 3 APIs: Thoughts & Planner Boards", () => {
  let prisma: PrismaClient;

  beforeEach(() => {
    prisma = createPhase3PrismaMock();
  });

  it("supports Thoughts CRUD, counts, and cursor pagination", async () => {
    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "think@example.com",
      password: "strongpassword123",
      name: "Thinker",
    });

    await agent.post("/api/thoughts").send({ content: "First thought" });
    await agent.post("/api/thoughts").send({ content: "Second thought" });
    const third = await agent.post("/api/thoughts").send({ content: "Third thought" });
    expect(third.status).toBe(201);

    const page1 = await agent.get("/api/thoughts?status=open&limit=2");
    expect(page1.status).toBe(200);
    expect(page1.body.thoughts).toHaveLength(2);
    expect(page1.body.counts).toEqual({ open: 3, resolved: 0 });
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await agent.get(
      `/api/thoughts?status=open&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`,
    );
    expect(page2.body.thoughts).toHaveLength(1);
    expect(page2.body.thoughts[0].content).toBe("First thought");
    expect(page2.body.nextCursor).toBeNull();

    // Resolve one thought
    const resolved = await agent
      .patch(`/api/thoughts/${third.body.thought.id}`)
      .send({ status: "resolved" });
    expect(resolved.status).toBe(200);
    expect(resolved.body.thought.status).toBe("resolved");
    expect(resolved.body.thought.resolvedAt).toBeTruthy();

    const countsAfter = await agent.get("/api/thoughts?status=resolved");
    expect(countsAfter.body.counts).toEqual({ open: 2, resolved: 1 });
  });

  it("auto-seeds a board, excludes sceneData in list, and enforces optimistic locking", async () => {
    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "sketch@example.com",
      password: "strongpassword123",
      name: "Architect",
    });

    const list = await agent.get("/api/planner-boards");
    expect(list.status).toBe(200);
    expect(list.body.boards).toHaveLength(1);
    expect(list.body.boards[0].sceneData).toBeUndefined(); // Excluded from list payload!
    const boardId = list.body.boards[0].id as string;

    const saveOk = await agent.put(`/api/planner-boards/${boardId}/scene`).send({
      expectedVersion: 1,
      scene: {
        schemaVersion: 2,
        engine: "excalidraw",
        elements: [{ id: "el-1", type: "rectangle", x: 10, y: 20 }],
      },
    });
    expect(saveOk.status).toBe(200);
    expect(saveOk.body.board.version).toBe(2);

    // Stale write with old version=1 must fail with 409 Conflict
    const stale = await agent.put(`/api/planner-boards/${boardId}/scene`).send({
      expectedVersion: 1,
      scene: {
        schemaVersion: 2,
        engine: "excalidraw",
        elements: [],
      },
    });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("BOARD_VERSION_CONFLICT");

    const renamed = await agent.patch(`/api/planner-boards/${boardId}`).send({
      title: "Focus session model",
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body.board.title).toBe("Focus session model");
  });
});
