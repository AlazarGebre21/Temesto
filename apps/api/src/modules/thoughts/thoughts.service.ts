import type { PrismaClient } from "@prisma/client";
import type { ThoughtStatus } from "@temesto/shared";
import { AppError } from "../../lib/errors.js";

export interface ThoughtNoteResponse {
  id: string;
  content: string;
  status: ThoughtStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ThoughtListResponse {
  thoughts: ThoughtNoteResponse[];
  nextCursor: string | null;
  counts: {
    open: number;
    resolved: number;
  };
}

function toResponse(row: {
  id: string;
  content: string;
  status: ThoughtStatus;
  createdAt: Date;
  resolvedAt: Date | null;
}): ThoughtNoteResponse {
  return {
    id: row.id,
    content: row.content,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  };
}

export class ThoughtsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(
    userId: string,
    opts: { status?: ThoughtStatus; cursor?: string; limit?: number },
  ): Promise<ThoughtListResponse> {
    const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
    const statusFilter = opts.status;

    let cursorDate: Date | undefined;
    if (opts.cursor) {
      const parsed = new Date(opts.cursor);
      if (Number.isNaN(parsed.getTime())) {
        throw new AppError(400, "INVALID_CURSOR", "Invalid pagination cursor");
      }
      cursorDate = parsed;
    }

    const [rows, openCount, resolvedCount] = await Promise.all([
      this.prisma.thoughtNote.findMany({
        where: {
          userId,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(cursorDate ? { createdAt: { lt: cursorDate } } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
      }),
      this.prisma.thoughtNote.count({ where: { userId, status: "open" } }),
      this.prisma.thoughtNote.count({ where: { userId, status: "resolved" } }),
    ]);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1]!.createdAt.toISOString() : null;

    return {
      thoughts: pageRows.map(toResponse),
      nextCursor,
      counts: {
        open: openCount,
        resolved: resolvedCount,
      },
    };
  }

  async create(userId: string, content: string): Promise<ThoughtNoteResponse> {
    const row = await this.prisma.thoughtNote.create({
      data: {
        userId,
        content,
        status: "open",
      },
    });
    return toResponse(row);
  }

  async update(
    userId: string,
    id: string,
    input: { content?: string; status?: ThoughtStatus },
  ): Promise<ThoughtNoteResponse> {
    const existing = await this.prisma.thoughtNote.findFirst({
      where: { id, userId },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw new AppError(404, "THOUGHT_NOT_FOUND", "Thought note not found");
    }

    const nextStatus = input.status;
    const resolvedAtPatch =
      nextStatus === undefined
        ? {}
        : nextStatus === "resolved"
          ? { resolvedAt: new Date() }
          : { resolvedAt: null };

    const updated = await this.prisma.thoughtNote.update({
      where: { id },
      data: {
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(nextStatus !== undefined ? { status: nextStatus } : {}),
        ...resolvedAtPatch,
      },
    });

    return toResponse(updated);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.thoughtNote.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "THOUGHT_NOT_FOUND", "Thought note not found");
    }
    await this.prisma.thoughtNote.delete({ where: { id } });
  }
}
