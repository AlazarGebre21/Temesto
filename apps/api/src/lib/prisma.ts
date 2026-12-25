import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __temestoPrisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.__temestoPrisma) {
    globalForPrisma.__temestoPrisma = new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return globalForPrisma.__temestoPrisma;
}
