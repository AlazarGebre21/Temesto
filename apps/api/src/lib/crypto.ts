import crypto from "node:crypto";
import { hash as argon2Hash, verify as argon2Verify } from "@node-rs/argon2";

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2Hash(plainPassword, {
    algorithm: 2, // Algorithm.Argon2id (numeric to satisfy isolatedModules)
    memoryCost: 19456, // OWASP baseline (19 MiB)
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(passwordHash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2Verify(passwordHash, plainPassword);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}
