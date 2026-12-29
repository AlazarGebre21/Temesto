import crypto from "node:crypto";
import { Router, type RequestHandler, type Response } from "express";
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "@temesto/shared";
import type { AppEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { authRateLimiter } from "../../middleware/rateLimiter.js";
import type { AuthService } from "./auth.service.js";

const OAUTH_STATE_COOKIE = "temesto_oauth_state";
const OAUTH_VERIFIER_COOKIE = "temesto_oauth_verifier";

function setSessionCookie(res: Response, env: AppEnv, token: string, expiresAt: Date): void {
  res.cookie(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

function clearSessionCookie(res: Response, env: AppEnv): void {
  res.clearCookie(env.SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}

function safeTimingEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createAuthRouter(
  authService: AuthService,
  requireAuth: RequestHandler,
  env: AppEnv,
): Router {
  const router = Router();

  router.post("/register", authRateLimiter, async (req, res) => {
    const input = registerSchema.parse(req.body);
    const { user, token, expiresAt } = await authService.register(input);
    setSessionCookie(res, env, token, expiresAt);
    res.status(201).json({ user });
  });

  router.post("/login", authRateLimiter, async (req, res) => {
    const input = loginSchema.parse(req.body);
    const { user, token, expiresAt } = await authService.login(input);
    setSessionCookie(res, env, token, expiresAt);
    res.status(200).json({ user });
  });

  router.post("/logout", requireAuth, async (req, res) => {
    await authService.logout(req.sessionTokenHash);
    clearSessionCookie(res, env);
    res.status(204).send();
  });

  router.get("/me", requireAuth, async (req, res) => {
    const user = await authService.getMe(req.user!.id);
    res.status(200).json({ user });
  });

  router.patch("/profile", requireAuth, async (req, res) => {
    const input = updateProfileSchema.parse(req.body);
    const user = await authService.updateProfile(req.user!.id, input.name);
    res.status(200).json({ user });
  });

  router.patch("/password", requireAuth, async (req, res) => {
    const input = changePasswordSchema.parse(req.body);
    await authService.changePassword(req.user!.id, input.currentPassword, input.newPassword);
    res.status(204).send();
  });

  router.get("/google", authRateLimiter, (_req, res) => {
    const { authUrl, state, codeVerifier } = authService.startGoogleOAuth();
    const cookieOpts = {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/api/auth/google/callback",
      maxAge: 10 * 60 * 1000, // 10 minutes
    };

    res.cookie(OAUTH_STATE_COOKIE, state, cookieOpts);
    res.cookie(OAUTH_VERIFIER_COOKIE, codeVerifier, cookieOpts);
    res.redirect(302, authUrl);
  });

  router.get("/google/callback", authRateLimiter, async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const cookieState =
      typeof req.cookies?.[OAUTH_STATE_COOKIE] === "string" ? req.cookies[OAUTH_STATE_COOKIE] : "";
    const codeVerifier =
      typeof req.cookies?.[OAUTH_VERIFIER_COOKIE] === "string"
        ? req.cookies[OAUTH_VERIFIER_COOKIE]
        : "";

    const clearOpts = {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/api/auth/google/callback",
    };
    res.clearCookie(OAUTH_STATE_COOKIE, clearOpts);
    res.clearCookie(OAUTH_VERIFIER_COOKIE, clearOpts);

    if (!code || !state || !cookieState || !codeVerifier || !safeTimingEqual(state, cookieState)) {
      throw new AppError(400, "OAUTH_STATE_MISMATCH", "Invalid or expired Google OAuth state");
    }

    const { token, expiresAt } = await authService.completeGoogleOAuth({ code, codeVerifier });
    setSessionCookie(res, env, token, expiresAt);
    res.redirect(302, `${env.WEB_ORIGIN}/`);
  });

  return router;
}
