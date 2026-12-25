import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocalDiskStorageAdapter } from "../src/lib/storage.js";

describe("LocalDiskStorageAdapter", () => {
  let tmpDir: string;
  let storage: LocalDiskStorageAdapter;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "temesto-storage-"));
    storage = new LocalDiskStorageAdapter(tmpDir);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("puts, checks, streams ranges, and deletes objects safely", async () => {
    const data = Buffer.from("0123456789abcdef");
    const meta = await storage.putObject("user-1/track.wav", data, "audio/wav");
    expect(meta.sizeBytes).toBe(16);
    expect(await storage.exists("user-1/track.wav")).toBe(true);

    const { stream, totalSize, start, end } = await storage.getObjectStream("user-1/track.wav", {
      start: 4,
      end: 9,
    });
    expect(totalSize).toBe(16);
    expect(start).toBe(4);
    expect(end).toBe(9);

    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString()).toBe("456789");

    await storage.deleteObject("user-1/track.wav");
    expect(await storage.exists("user-1/track.wav")).toBe(false);
  });

  it("blocks path traversal attempts", async () => {
    await expect(
      storage.putObject("../../outside.txt", Buffer.from("nope"), "text/plain"),
    ).rejects.toThrow(/Invalid storage key/);
  });
});
