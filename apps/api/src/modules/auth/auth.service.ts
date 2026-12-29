import type { PrismaClient } from "@prisma/client";
import { OAuth2Client } from "google-auth-library";
import {
  isValidTimezone,
  type LoginInput,
  type PublicUser,
  type RegisterInput,
} from "@temesto/shared";
import { isGoogleOAuthConfigured, type AppEnv } from "../../config/env.js";
import {
  createPkcePair,
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
} from "../../lib/crypto.js";
import { AppError } from "../../lib/errors.js";

export interface GoogleUserProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string | null;
}

export interface GoogleOAuthClient {
  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string;
  exchangeCodeForProfile(params: { code: string; codeVerifier: string }): Promise<GoogleUserProfile>;
}

export function createGoogleOAuthClient(env: AppEnv): GoogleOAuthClient | null {
  if (!isGoogleOAuthConfigured(env)) return null;

  const client = new OAuth2Client(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  );

  return {
    buildAuthorizationUrl({ state, codeChallenge }) {
      return client.generateAuthUrl({
        access_type: "online",
        scope: ["openid", "email", "profile"],
        state,
        code_challenge: codeChallenge,
        code_challenge_method: "S256" as never,
        prompt: "select_account",
      });
    },
    async exchangeCodeForProfile({ code, codeVerifier }) {
      const tokenRes = await client.getToken({
        code,
        codeVerifier,
      });

      const idToken = tokenRes.tokens.id_token;
      if (!idToken) {
        throw new AppError(401, "OAUTH_TOKEN_INVALID", "Google did not return an ID token");
      }

      const ticket = await client.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email) {
        throw new AppError(401, "OAUTH_PROFILE_INVALID", "Incomplete Google account profile");
      }

      return {
        sub: payload.sub,
        email: payload.email.toLowerCase(),
        emailVerified: payload.email_verified === true,
        name: payload.name?.trim() || payload.email.split("@")[0] || "Temesጦ User",
        picture: payload.picture ?? null,
      };
    },
  };
}

function toPublicUser(user: {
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
  oauthAccounts?: Array<{ provider: string }>;
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    dailyFocusGoalMin: user.dailyFocusGoalMin,
    pomoFocusMin: user.pomoFocusMin,
    pomoShortBreakMin: user.pomoShortBreakMin,
    pomoLongBreakMin: user.pomoLongBreakMin,
    timezone: user.timezone,
    storageUsedBytes: Number(user.storageUsedBytes),
    hasPassword: Boolean(user.passwordHash),
    googleLinked: Boolean(user.oauthAccounts?.some((a) => a.provider === "google")),
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly env: AppEnv,
    private readonly googleClient: GoogleOAuthClient | null,
  ) {}

  private async issueSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = generateOpaqueToken(32);
    const tokenHash = sha256Hex(token);
    const expiresAt = new Date(Date.now() + this.env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.prisma.userSession.create({
      data: { userId, tokenHash, expiresAt },
    });

    return { token, expiresAt };
  }

  async register(input: RegisterInput): Promise<{ user: PublicUser; token: string; expiresAt: Date }> {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppError(409, "EMAIL_IN_USE", "An account with this email already exists");
    }

    const passwordHash = await hashPassword(input.password);
    const timezone = input.timezone && isValidTimezone(input.timezone) ? input.timezone : "UTC";

    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash,
        name: input.name,
        timezone,
      },
      include: { oauthAccounts: { select: { provider: true } } },
    });

    const session = await this.issueSession(user.id);
    return { user: toPublicUser(user), ...session };
  }

  async login(input: LoginInput): Promise<{ user: PublicUser; token: string; expiresAt: Date }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      include: { oauthAccounts: { select: { provider: true } } },
    });

    if (!user || !user.passwordHash) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const session = await this.issueSession(user.id);
    return { user: toPublicUser(user), ...session };
  }

  async logout(tokenHash: string | undefined): Promise<void> {
    if (!tokenHash) return;
    await this.prisma.userSession.deleteMany({ where: { tokenHash } });
  }

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { oauthAccounts: { select: { provider: true } } },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found");
    }
    return toPublicUser(user);
  }

  async updateProfile(userId: string, name: string): Promise<PublicUser> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { name },
      include: { oauthAccounts: { select: { provider: true } } },
    });
    return toPublicUser(updated);
  }

  async changePassword(
    userId: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found");
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        throw new AppError(400, "CURRENT_PASSWORD_REQUIRED", "Enter your current password");
      }
      const ok = await verifyPassword(user.passwordHash, currentPassword);
      if (!ok) {
        throw new AppError(401, "INVALID_CREDENTIALS", "Current password is incorrect");
      }
    }

    const nextHash = await hashPassword(newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: nextHash },
    });
  }

  startGoogleOAuth(): { authUrl: string; state: string; codeVerifier: string } {
    if (!this.googleClient) {
      throw new AppError(
        503,
        "GOOGLE_OAUTH_NOT_CONFIGURED",
        "Google OAuth is not configured on this server",
      );
    }

    const state = generateOpaqueToken(24);
    const { codeVerifier, codeChallenge } = createPkcePair();
    const authUrl = this.googleClient.buildAuthorizationUrl({ state, codeChallenge });
    return { authUrl, state, codeVerifier };
  }

  async completeGoogleOAuth(params: {
    code: string;
    codeVerifier: string;
  }): Promise<{ user: PublicUser; token: string; expiresAt: Date }> {
    if (!this.googleClient) {
      throw new AppError(
        503,
        "GOOGLE_OAUTH_NOT_CONFIGURED",
        "Google OAuth is not configured on this server",
      );
    }

    const profile = await this.googleClient.exchangeCodeForProfile(params);

    // 1. Existing linked Google account
    const existingOAuth = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: profile.sub,
        },
      },
      include: {
        user: {
          include: { oauthAccounts: { select: { provider: true } } },
        },
      },
    });

    if (existingOAuth) {
      const session = await this.issueSession(existingOAuth.user.id);
      return { user: toPublicUser(existingOAuth.user), ...session };
    }

    // 2. Auto-link to existing email account ONLY when Google reports email_verified === true
    const existingByEmail = await this.prisma.user.findUnique({
      where: { email: profile.email },
      include: { oauthAccounts: { select: { provider: true } } },
    });

    if (existingByEmail) {
      if (!profile.emailVerified) {
        throw new AppError(
          403,
          "OAUTH_EMAIL_NOT_VERIFIED",
          "Google email must be verified before linking to an existing account",
        );
      }

      await this.prisma.oAuthAccount.create({
        data: {
          userId: existingByEmail.id,
          provider: "google",
          providerAccountId: profile.sub,
        },
      });

      const refreshed = await this.prisma.user.findUniqueOrThrow({
        where: { id: existingByEmail.id },
        include: { oauthAccounts: { select: { provider: true } } },
      });
      const session = await this.issueSession(refreshed.id);
      return { user: toPublicUser(refreshed), ...session };
    }

    // 3. Create brand new user + Google OAuth link
    const created = await this.prisma.user.create({
      data: {
        email: profile.email,
        passwordHash: null,
        name: profile.name,
        avatarUrl: profile.picture,
        oauthAccounts: {
          create: {
            provider: "google",
            providerAccountId: profile.sub,
          },
        },
      },
      include: { oauthAccounts: { select: { provider: true } } },
    });

    const session = await this.issueSession(created.id);
    return { user: toPublicUser(created), ...session };
  }
}
