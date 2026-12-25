import type { Prisma, PrismaClient } from "@prisma/client";
import { splitSessionByLocalDate, type TimerMode, type SessionStatus } from "@temesto/shared";
import { AppError } from "../../lib/errors.js";

export interface CreateFocusSessionDto {
  id: string;
  calendarTaskId?: string | null;
  categoryId?: string | null;
  mode: TimerMode;
  status: SessionStatus;
  plannedDurationSec?: number | null;
  actualDurationSec: number;
  startedAt: string;
  endedAt: string;
}

export interface FocusSessionResponse {
  id: string;
  calendarTaskId: string | null;
  categoryId: string | null;
  mode: TimerMode;
  status: SessionStatus;
  plannedDurationSec: number | null;
  actualDurationSec: number;
  startedAt: string;
  endedAt: string;
}

function toResponse(row: {
  id: string;
  calendarTaskId: string | null;
  categoryId: string | null;
  mode: TimerMode;
  status: SessionStatus;
  plannedDurationSec: number | null;
  actualDurationSec: number;
  startedAt: Date;
  endedAt: Date;
}): FocusSessionResponse {
  return {
    id: row.id,
    calendarTaskId: row.calendarTaskId,
    categoryId: row.categoryId,
    mode: row.mode,
    status: row.status,
    plannedDurationSec: row.plannedDurationSec,
    actualDurationSec: row.actualDurationSec,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt.toISOString(),
  };
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

export class SessionsService {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(
    userId: string,
    userTimezone: string,
    input: CreateFocusSessionDto,
  ): Promise<{ session: FocusSessionResponse; duplicate: boolean }> {
    const startedAt = new Date(input.startedAt);
    const endedAt = new Date(input.endedAt);

    if (endedAt.getTime() < startedAt.getTime()) {
      throw new AppError(400, "INVALID_TIME_RANGE", "endedAt must be after startedAt");
    }

    // Fast idempotency check for retries / multi-tab duplicate submissions
    const existing = await this.prisma.focusSession.findUnique({
      where: { id: input.id },
    });
    if (existing) {
      if (existing.userId !== userId) {
        throw new AppError(409, "SESSION_ID_CONFLICT", "Session ID already exists");
      }
      return { session: toResponse(existing), duplicate: true };
    }

    // Verify ownership of optional linked entities (prevent cross-tenant references)
    let resolvedCategoryId = input.categoryId ?? null;
    if (input.calendarTaskId) {
      const task = await this.prisma.calendarTask.findFirst({
        where: { id: input.calendarTaskId, userId },
        select: { id: true, categoryId: true },
      });
      if (!task) {
        throw new AppError(404, "CALENDAR_TASK_NOT_FOUND", "Linked calendar task not found");
      }
      if (!resolvedCategoryId && task.categoryId) {
        resolvedCategoryId = task.categoryId;
      }
    }

    if (resolvedCategoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: resolvedCategoryId, userId },
        select: { id: true },
      });
      if (!category) {
        throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
      }
    }

    const slices = splitSessionByLocalDate(
      startedAt,
      endedAt,
      input.actualDurationSec,
      userTimezone,
    );
    const categoryKey = resolvedCategoryId ?? "__none__";
    const isCompleted = input.status === "completed";

    try {
      const created = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        const session = await tx.focusSession.create({
          data: {
            id: input.id,
            userId,
            calendarTaskId: input.calendarTaskId ?? null,
            categoryId: resolvedCategoryId,
            mode: input.mode,
            status: input.status,
            plannedDurationSec: input.plannedDurationSec ?? null,
            actualDurationSec: input.actualDurationSec,
            startedAt,
            endedAt,
          },
        });

        for (const slice of slices) {
          const localDate = new Date(`${slice.localDate}T00:00:00.000Z`);
          await tx.dailyFocusStats.upsert({
            where: {
              userId_localDate_categoryKey: {
                userId,
                localDate,
                categoryKey,
              },
            },
            create: {
              userId,
              localDate,
              categoryKey,
              categoryId: resolvedCategoryId,
              totalFocusSec: slice.seconds,
              sessionCount: 1,
              completedCount: isCompleted ? 1 : 0,
            },
            update: {
              totalFocusSec: { increment: slice.seconds },
              sessionCount: { increment: 1 },
              completedCount: { increment: isCompleted ? 1 : 0 },
            },
          });
        }

        return session;
      });

      return { session: toResponse(created), duplicate: false };
    } catch (err) {
      // Handle rare concurrent race on identical client UUID
      if (isUniqueConstraintError(err)) {
        const winner = await this.prisma.focusSession.findUnique({ where: { id: input.id } });
        if (winner && winner.userId === userId) {
          return { session: toResponse(winner), duplicate: true };
        }
        throw new AppError(409, "SESSION_ID_CONFLICT", "Session ID already exists");
      }
      throw err;
    }
  }
}
