import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { getPrisma } from "./lib/prisma.js";
import { createStorageAdapter } from "./lib/storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const env = getEnv();
const prisma = getPrisma();
const storageDir = path.resolve(__dirname, "../../../", env.LOCAL_STORAGE_DIR);
const storage = createStorageAdapter(env.STORAGE_DRIVER, storageDir);

const app = createApp({ prisma, env, storage });

const server = app.listen(env.API_PORT, (err?: Error) => {
  if (err) {
    logger.fatal({ err, port: env.API_PORT }, "Failed to start Temesጦ API server");
    process.exit(1);
  }
  logger.info({ port: env.API_PORT, env: env.NODE_ENV }, "Temesጦ API server started");
});

server.on("error", (err) => {
  logger.fatal({ err, port: env.API_PORT }, "API server socket error");
  process.exit(1);
});

async function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down API server gracefully");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
