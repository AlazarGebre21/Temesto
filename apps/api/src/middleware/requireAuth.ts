import type { RequestHandler } from "express";
import type { PrismaClient } from "@prisma/client";
import type { AppEnv } from "../config/env.js";
import { sha256Hex } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  timezone: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      sessionTokenHash?: string;
    }
  }
}

export function createRequireAuth(prisma: PrismaClient, env: AppEnv): RequestHandler {
  return async (req, _res, next) => {
    const rawToken = req.cookies?.[env.SESSION_COOKIE_NAME];
    if (typeof rawToken !== "string" || !rawToken) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await prisma.userSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            timezone: true,
          },
        },
      },
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      if (session) {
        // Best-effort cleanup of expired session
        await prisma.userSession.delete({ where: { id: session.id } }).catch(() => undefined);
      }
      throw new AppError(401, "UNAUTHORIZED", "Session expired or invalid");
    }

    req.user = session.user;
    req.sessionTokenHash = tokenHash;
    next();
  };
}
