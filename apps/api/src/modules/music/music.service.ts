import crypto from "node:crypto";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { parseYouTubeVideoId, type MusicSourceType } from "@temesto/shared";
import type { AppEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import type { StorageAdapter } from "../../lib/storage.js";

export interface MusicTrackResponse {
  id: string;
  title: string;
  sourceType: MusicSourceType;
  mimeType: string | null;
  fileSizeBytes: number | null;
  youtubeVideoId: string | null;
  streamUrl: string | null;
  isSystemDefault: boolean;
  createdAt: string;
}

const ALLOWED_AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".flac", ".webm"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "audio/x-flac",
  "audio/webm",
  "video/webm",
]);

/**
 * Lightweight magic-byte check to ensure uploaded buffers are genuine audio formats.
 */
function hasValidAudioSignature(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // WAV: "RIFF"...."WAVE"
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WAVE") {
    return true;
  }
  // MP3: ID3 tag or MPEG frame sync (0xFF 0xE0..0xFF)
  if (buf.subarray(0, 3).toString("ascii") === "ID3") return true;
  if (buf[0] === 0xff && (buf[1]! & 0xe0) === 0xe0) return true;
  // OGG: "OggS"
  if (buf.subarray(0, 4).toString("ascii") === "OggS") return true;
  // FLAC: "fLaC"
  if (buf.subarray(0, 4).toString("ascii") === "fLaC") return true;
  // MP4/M4A: ...."ftyp"
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") return true;
  // WebM/Matroska EBML header
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
  return false;
}

function toResponse(row: {
  id: string;
  userId: string | null;
  title: string;
  sourceType: MusicSourceType;
  mimeType: string | null;
  fileSizeBytes: number | null;
  youtubeVideoId: string | null;
  createdAt: Date;
}): MusicTrackResponse {
  return {
    id: row.id,
    title: row.title,
    sourceType: row.sourceType,
    mimeType: row.mimeType,
    fileSizeBytes: row.fileSizeBytes,
    youtubeVideoId: row.youtubeVideoId,
    streamUrl: row.sourceType === "youtube" ? null : `/api/music/${row.id}/stream`,
    isSystemDefault: row.userId === null && row.sourceType === "default",
    createdAt: row.createdAt.toISOString(),
  };
}

export class MusicService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage: StorageAdapter,
    private readonly env: AppEnv,
  ) {}

  async listTracks(userId: string): Promise<MusicTrackResponse[]> {
    const tracks = await this.prisma.musicTrack.findMany({
      where: {
        OR: [{ userId: null, sourceType: "default" }, { userId }],
      },
      orderBy: [{ sourceType: "asc" }, { createdAt: "desc" }],
    });

    return tracks.map(toResponse);
  }

  async addYouTubeTrack(
    userId: string,
    input: { url: string; title?: string },
  ): Promise<MusicTrackResponse> {
    const videoId = parseYouTubeVideoId(input.url);
    if (!videoId) {
      throw new AppError(400, "INVALID_YOUTUBE_URL", "Please paste a valid YouTube video URL");
    }

    const created = await this.prisma.musicTrack.create({
      data: {
        userId,
        title: input.title?.trim() || "YouTube focus mix",
        sourceType: "youtube",
        youtubeVideoId: videoId,
      },
    });

    return toResponse(created);
  }

  async uploadAudioTrack(
    userId: string,
    file: { originalname: string; mimetype: string; buffer: Buffer; size: number },
    title?: string,
  ): Promise<MusicTrackResponse> {
    if (file.size > this.env.MAX_AUDIO_UPLOAD_BYTES) {
      throw new AppError(413, "FILE_TOO_LARGE", "Audio file exceeds the 30 MB limit");
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_AUDIO_EXTENSIONS.has(ext) || !ALLOWED_AUDIO_MIMES.has(file.mimetype)) {
      throw new AppError(
        400,
        "UNSUPPORTED_AUDIO_FORMAT",
        "Supported formats: MP3, WAV, OGG, M4A, FLAC, and WebM",
      );
    }

    if (!hasValidAudioSignature(file.buffer)) {
      throw new AppError(400, "INVALID_AUDIO_FILE", "File content is not a valid audio file");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { storageUsedBytes: true },
    });
    if (!user) {
      throw new AppError(404, "USER_NOT_FOUND", "User not found");
    }

    const nextTotal = Number(user.storageUsedBytes) + file.size;
    if (nextTotal > this.env.USER_STORAGE_QUOTA_BYTES) {
      throw new AppError(
        413,
        "STORAGE_QUOTA_EXCEEDED",
        "Upload exceeds your account storage quota",
      );
    }

    const storageKey = `users/${userId}/${crypto.randomUUID()}${ext}`;
    const displayTitle =
      title?.trim() || path.basename(file.originalname, ext).slice(0, 100) || "Uploaded track";

    await this.storage.putObject(storageKey, file.buffer, file.mimetype);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const track = await tx.musicTrack.create({
          data: {
            userId,
            title: displayTitle,
            sourceType: "upload",
            storageKey,
            mimeType: file.mimetype,
            fileSizeBytes: file.size,
          },
        });

        await tx.user.update({
          where: { id: userId },
          data: {
            storageUsedBytes: { increment: BigInt(file.size) },
          },
        });

        return track;
      });

      return toResponse(created);
    } catch (err) {
      await this.storage.deleteObject(storageKey).catch(() => undefined);
      throw err;
    }
  }

  async openTrackStream(
    userId: string,
    id: string,
    rangeHeader?: string,
  ): Promise<{
    stream: NodeJS.ReadableStream;
    mimeType: string;
    totalSize: number;
    start: number;
    end: number;
    isPartial: boolean;
  }> {
    const track = await this.prisma.musicTrack.findFirst({
      where: {
        id,
        OR: [{ userId: null, sourceType: "default" }, { userId }],
      },
    });

    if (!track || !track.storageKey || track.sourceType === "youtube") {
      throw new AppError(404, "TRACK_NOT_FOUND", "Audio track not found");
    }

    let range: { start: number; end?: number } | undefined;
    let isPartial = false;

    if (rangeHeader && rangeHeader.startsWith("bytes=")) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = Number.parseInt(match[1]!, 10);
        const end = match[2] ? Number.parseInt(match[2], 10) : undefined;
        range = { start, ...(end !== undefined ? { end } : {}) };
        isPartial = true;
      }
    }

    const result = await this.storage.getObjectStream(track.storageKey, range);
    return {
      stream: result.stream,
      mimeType: track.mimeType ?? "audio/mpeg",
      totalSize: result.totalSize,
      start: result.start,
      end: result.end,
      isPartial,
    };
  }

  async deleteTrack(userId: string, id: string): Promise<void> {
    const track = await this.prisma.musicTrack.findFirst({
      where: { id, userId },
    });
    if (!track) {
      throw new AppError(404, "TRACK_NOT_FOUND", "Track not found or cannot be deleted");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.musicTrack.delete({ where: { id: track.id } });
      if (track.sourceType === "upload" && track.fileSizeBytes) {
        await tx.user.update({
          where: { id: userId },
          data: {
            storageUsedBytes: { decrement: BigInt(track.fileSizeBytes) },
          },
        });
      }
    });

    if (track.storageKey) {
      await this.storage.deleteObject(track.storageKey).catch(() => undefined);
    }
  }
}
