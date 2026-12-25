import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { AppError } from "./errors.js";

export interface StoredObjectMeta {
  sizeBytes: number;
  mimeType: string;
}

export interface StorageStreamResult {
  stream: Readable;
  totalSize: number;
  start: number;
  end: number;
}

/**
 * Storage adapter abstraction so local dev uses disk while 1M+ scale swaps cleanly
 * to S3 / Cloudflare R2 / MinIO with presigned URLs.
 */
export interface StorageAdapter {
  putObject(key: string, data: Buffer, mimeType: string): Promise<StoredObjectMeta>;
  getObjectStream(key: string, range?: { start: number; end?: number }): Promise<StorageStreamResult>;
  deleteObject(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

export class LocalDiskStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  private resolveSafePath(key: string): string {
    const normalized = key.replaceAll("\\", "/").replace(/^\/+/, "");
    const resolved = path.resolve(this.rootDir, normalized);
    const relative = path.relative(this.rootDir, resolved);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new AppError(400, "INVALID_STORAGE_KEY", "Invalid storage key");
    }
    return resolved;
  }

  async putObject(key: string, data: Buffer, mimeType: string): Promise<StoredObjectMeta> {
    const target = this.resolveSafePath(key);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    await fsp.writeFile(target, data);
    return { sizeBytes: data.byteLength, mimeType };
  }

  async getObjectStream(
    key: string,
    range?: { start: number; end?: number },
  ): Promise<StorageStreamResult> {
    const target = this.resolveSafePath(key);
    const stat = await fsp.stat(target);
    const totalSize = stat.size;

    const start = range ? Math.max(0, Math.min(range.start, totalSize - 1)) : 0;
    const end =
      range?.end !== undefined ? Math.max(start, Math.min(range.end, totalSize - 1)) : totalSize - 1;

    const stream = fs.createReadStream(target, { start, end });
    return { stream, totalSize, start, end };
  }

  async deleteObject(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    try {
      await fsp.unlink(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    const target = this.resolveSafePath(key);
    try {
      await fsp.access(target);
      return true;
    } catch {
      return false;
    }
  }
}

export function createStorageAdapter(driver: "local" | "s3", localDir: string): StorageAdapter {
  if (driver === "local") {
    return new LocalDiskStorageAdapter(localDir);
  }
  throw new Error(
    "S3 storage adapter is not yet configured in Phase 0. Set STORAGE_DRIVER=local for local development.",
  );
}
