import crypto from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import type { AppEnv } from "../src/config/env.js";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";
import type { GoogleOAuthClient, GoogleUserProfile } from "../src/modules/auth/auth.service.js";

interface MemUser {
  id: string;
  email: string;
  passwordHash: string | null;
  name: string;
  avatarUrl: string | null;
  dailyFocusGoalMin: number;
  pomoFocusMin: number;
  pomoShortBreakMin: number;
  pomoLongBreakMin: number;
  timezone: string;
  storageUsedBytes: bigint;
  createdAt: Date;
}

function createInMemoryPrismaMock() {
  const users = new Map<string, MemUser>();
  const sessions = new Map<string, { id: string; userId: string; tokenHash: string; expiresAt: Date }>();
  const oauthAccounts = new Map<string, { id: string; userId: string; provider: string; providerAccountId: string }>();

  const attachOAuth = (u: MemUser) => ({
    ...u,
    oauthAccounts: Array.from(oauthAccounts.values())
      .filter((a) => a.userId === u.id)
      .map((a) => ({ provider: a.provider })),
  });

  const prisma = {
    $queryRaw: vi.fn().mockResolvedValue([{ "?column?": 1 }]),
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
        const found = where.id
          ? users.get(where.id)
          : Array.from(users.values()).find((u) => u.email === where.email);
        return found ? attachOAuth(found) : null;
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
        const found = users.get(where.id);
        if (!found) throw new Error("User not found");
        return attachOAuth(found);
      }),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            email: string;
            passwordHash: string | null;
            name: string;
            avatarUrl?: string | null;
            timezone?: string;
            oauthAccounts?: { create: { provider: string; providerAccountId: string } };
          };
        }) => {
          const user: MemUser = {
            id: crypto.randomUUID(),
            email: data.email,
            passwordHash: data.passwordHash,
            name: data.name,
            avatarUrl: data.avatarUrl ?? null,
            dailyFocusGoalMin: 120,
            pomoFocusMin: 25,
            pomoShortBreakMin: 5,
            pomoLongBreakMin: 15,
            timezone: data.timezone ?? "UTC",
            storageUsedBytes: 0n,
            createdAt: new Date(),
          };
          users.set(user.id, user);
          if (data.oauthAccounts?.create) {
            const acc = {
              id: crypto.randomUUID(),
              userId: user.id,
              provider: data.oauthAccounts.create.provider,
              providerAccountId: data.oauthAccounts.create.providerAccountId,
            };
            oauthAccounts.set(`${acc.provider}:${acc.providerAccountId}`, acc);
          }
          return attachOAuth(user);
        },
      ),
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
        if (!u) return null;
        return {
          ...s,
          user: { id: u.id, email: u.email, name: u.name, timezone: u.timezone },
        };
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        for (const [k, v] of sessions.entries()) {
          if (v.id === where.id) sessions.delete(k);
        }
      }),
      deleteMany: vi.fn(async ({ where }: { where: { tokenHash?: string } }) => {
        if (where.tokenHash) sessions.delete(where.tokenHash);
      }),
    },
    oAuthAccount: {
      findUnique: vi.fn(
        async ({
          where,
        }: {
          where: { provider_providerAccountId: { provider: string; providerAccountId: string } };
        }) => {
          const key = `${where.provider_providerAccountId.provider}:${where.provider_providerAccountId.providerAccountId}`;
          const acc = oauthAccounts.get(key);
          if (!acc) return null;
          const u = users.get(acc.userId);
          if (!u) return null;
          return { ...acc, user: attachOAuth(u) };
        },
      ),
      create: vi.fn(
        async ({ data }: { data: { userId: string; provider: string; providerAccountId: string } }) => {
          const acc = { id: crypto.randomUUID(), ...data };
          oauthAccounts.set(`${acc.provider}:${acc.providerAccountId}`, acc);
          return acc;
        },
      ),
    },
  };

  return prisma as unknown as PrismaClient;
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
  GOOGLE_CLIENT_ID: "test-google-client-id",
  GOOGLE_CLIENT_SECRET: "test-google-client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:4000/api/auth/google/callback",
  STORAGE_DRIVER: "local",
  LOCAL_STORAGE_DIR: "./uploads-test",
  MAX_AUDIO_UPLOAD_BYTES: 30 * 1024 * 1024,
  USER_STORAGE_QUOTA_BYTES: 200 * 1024 * 1024,
};

function makeFakeGoogleClient(profile: GoogleUserProfile): GoogleOAuthClient {
  return {
    buildAuthorizationUrl: ({ state, codeChallenge }) =>
      `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}&code_challenge=${encodeURIComponent(codeChallenge)}`,
    exchangeCodeForProfile: vi.fn().mockResolvedValue(profile),
  };
}

describe("API Health & Auth Flows", () => {
  let prisma: PrismaClient;

  beforeEach(() => {
    prisma = createInMemoryPrismaMock();
  });

  it("returns ok on /healthz and ready on /readyz", async () => {
    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });

    const health = await request(app).get("/healthz");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("ok");

    const ready = await request(app).get("/readyz");
    expect(ready.status).toBe(200);
    expect(ready.body.db).toBe("ok");
  });

  it("registers, accesses /me, logs out, and logs back in with argon2id", async () => {
    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient: null,
    });
    const agent = request.agent(app);

    // Unauthenticated /me returns 401
    const unauth = await agent.get("/api/auth/me");
    expect(unauth.status).toBe(401);

    // Register
    const reg = await agent.post("/api/auth/register").send({
      email: "Leul@Example.com",
      password: "strongpassword123",
      name: "Leul",
      timezone: "Africa/Addis_Ababa",
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe("leul@example.com");
    expect(reg.body.user.hasPassword).toBe(true);
    expect(reg.body.user.passwordHash).toBeUndefined();

    // Duplicate email rejected
    const dup = await agent.post("/api/auth/register").send({
      email: "leul@example.com",
      password: "strongpassword123",
      name: "Leul",
    });
    expect(dup.status).toBe(409);

    // Authenticated /me
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.timezone).toBe("Africa/Addis_Ababa");

    // Logout clears session
    const logout = await agent.post("/api/auth/logout");
    expect(logout.status).toBe(204);

    const afterLogout = await agent.get("/api/auth/me");
    expect(afterLogout.status).toBe(401);

    // Wrong password rejected
    const badLogin = await agent.post("/api/auth/login").send({
      email: "leul@example.com",
      password: "wrongpassword",
    });
    expect(badLogin.status).toBe(401);

    // Valid login succeeds
    const goodLogin = await agent.post("/api/auth/login").send({
      email: "leul@example.com",
      password: "strongpassword123",
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.user.email).toBe("leul@example.com");
  });

  it("handles direct Google OAuth PKCE redirect, CSRF state check, and account linking", async () => {
    const googleClient = makeFakeGoogleClient({
      sub: "google-sub-123",
      email: "oauth@example.com",
      emailVerified: true,
      name: "OAuth User",
      picture: "https://example.com/avatar.png",
    });

    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient,
    });
    const agent = request.agent(app);

    // Rejects tampered state
    const badState = await agent.get("/api/auth/google/callback?code=abc&state=forged");
    expect(badState.status).toBe(400);
    expect(badState.body.error.code).toBe("OAUTH_STATE_MISMATCH");

    // Starts OAuth flow & captures state
    const start = await agent.get("/api/auth/google");
    expect(start.status).toBe(302);
    const location = start.headers.location as string;
    const authUrl = new URL(location);
    const state = authUrl.searchParams.get("state");
    expect(state).toBeTruthy();
    expect(authUrl.searchParams.get("code_challenge")).toBeTruthy();

    // Completes callback with valid state
    const callback = await agent.get(
      `/api/auth/google/callback?code=valid-code&state=${encodeURIComponent(state!)}`,
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toBe(`${testEnv.WEB_ORIGIN}/`);

    // User is now authenticated
    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("oauth@example.com");
    expect(me.body.user.googleLinked).toBe(true);
    expect(me.body.user.hasPassword).toBe(false);
  });

  it("refuses to auto-link Google account when email is unverified", async () => {
    const googleClient = makeFakeGoogleClient({
      sub: "google-sub-unverified",
      email: "existing@example.com",
      emailVerified: false,
      name: "Existing",
      picture: null,
    });

    const app = createApp({
      prisma,
      env: testEnv,
      storage: new LocalDiskStorageAdapter("./uploads-test"),
      googleClient,
    });
    const agent = request.agent(app);

    await agent.post("/api/auth/register").send({
      email: "existing@example.com",
      password: "strongpassword123",
      name: "Existing",
    });

    const start = await agent.get("/api/auth/google");
    const state = new URL(start.headers.location as string).searchParams.get("state")!;
    const cb = await agent.get(
      `/api/auth/google/callback?code=valid-code&state=${encodeURIComponent(state)}`,
    );
    expect(cb.status).toBe(403);
    expect(cb.body.error.code).toBe("OAUTH_EMAIL_NOT_VERIFIED");
  });
});
