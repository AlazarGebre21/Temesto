import type { PrismaClient } from "@prisma/client";
import { isValidTimezone } from "@temesto/shared";
import { AppError } from "../../lib/errors.js";

export interface UserSettingsResponse {
  dailyFocusGoalMin: number;
  pomoFocusMin: number;
  pomoShortBreakMin: number;
  pomoLongBreakMin: number;
  timezone: string;
}

export interface UpdateSettingsDto {
  dailyFocusGoalMin?: number;
  pomoFocusMin?: number;
  pomoShortBreakMin?: number;
  pomoLongBreakMin?: number;
  timezone?: string;
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export class SettingsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getSettings(userId: string): Promise<UserSettingsResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        dailyFocusGoalMin: true,
        pomoFocusMin: true,
        pomoShortBreakMin: true,
        pomoLongBreakMin: true,
        timezone: true,
      },
    });
    if (!user) throw new AppError(404, "USER_NOT_FOUND", "User not found");
    return user;
  }

  async updateSettings(userId: string, input: UpdateSettingsDto): Promise<UserSettingsResponse> {
    if (input.timezone !== undefined && !isValidTimezone(input.timezone)) {
      throw new AppError(400, "INVALID_TIMEZONE", "Invalid IANA timezone");
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.dailyFocusGoalMin !== undefined
          ? { dailyFocusGoalMin: input.dailyFocusGoalMin }
          : {}),
        ...(input.pomoFocusMin !== undefined ? { pomoFocusMin: input.pomoFocusMin } : {}),
        ...(input.pomoShortBreakMin !== undefined
          ? { pomoShortBreakMin: input.pomoShortBreakMin }
          : {}),
        ...(input.pomoLongBreakMin !== undefined
          ? { pomoLongBreakMin: input.pomoLongBreakMin }
          : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      },
      select: {
        dailyFocusGoalMin: true,
        pomoFocusMin: true,
        pomoShortBreakMin: true,
        pomoLongBreakMin: true,
        timezone: true,
      },
    });
  }

  async exportData(userId: string): Promise<{
    exportedAt: string;
    categories: Array<{ id: string; name: string; color: string }>;
    calendarTasks: Array<{
      id: string;
      title: string;
      categoryId: string | null;
      scheduledDate: string;
      startTime: string | null;
      allocatedMin: number;
      status: string;
      notes: string | null;
    }>;
    focusSessions: Array<{
      id: string;
      calendarTaskId: string | null;
      categoryId: string | null;
      mode: string;
      status: string;
      plannedDurationSec: number | null;
      actualDurationSec: number;
      startedAt: string;
      endedAt: string;
    }>;
    thoughtNotes: Array<{
      id: string;
      content: string;
      status: string;
      createdAt: string;
      resolvedAt: string | null;
    }>;
  }> {
    const [categories, tasks, sessions, thoughts] = await Promise.all([
      this.prisma.category.findMany({
        where: { userId },
        select: { id: true, name: true, color: true },
      }),
      this.prisma.calendarTask.findMany({
        where: { userId },
        orderBy: { scheduledDate: "asc" },
      }),
      this.prisma.focusSession.findMany({
        where: { userId },
        orderBy: { startedAt: "asc" },
      }),
      this.prisma.thoughtNote.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      categories,
      calendarTasks: tasks.map((t) => ({
        id: t.id,
        title: t.title,
        categoryId: t.categoryId,
        scheduledDate: t.scheduledDate.toISOString().slice(0, 10),
        startTime: t.startTime,
        allocatedMin: t.allocatedMin,
        status: t.status,
        notes: t.notes,
      })),
      focusSessions: sessions.map((s) => ({
        id: s.id,
        calendarTaskId: s.calendarTaskId,
        categoryId: s.categoryId,
        mode: s.mode,
        status: s.status,
        plannedDurationSec: s.plannedDurationSec,
        actualDurationSec: s.actualDurationSec,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt.toISOString(),
      })),
      thoughtNotes: thoughts.map((n) => ({
        id: n.id,
        content: n.content,
        status: n.status,
        createdAt: n.createdAt.toISOString(),
        resolvedAt: n.resolvedAt ? n.resolvedAt.toISOString() : null,
      })),
    };
  }

  async exportSessionsCsv(userId: string): Promise<string> {
    const data = await this.exportData(userId);
    const header = [
      "id",
      "mode",
      "status",
      "planned_duration_sec",
      "actual_duration_sec",
      "started_at",
      "ended_at",
      "calendar_task_id",
      "category_id",
    ];
    const lines = [header.join(",")];
    for (const s of data.focusSessions) {
      lines.push(
        [
          s.id,
          s.mode,
          s.status,
          s.plannedDurationSec,
          s.actualDurationSec,
          s.startedAt,
          s.endedAt,
          s.calendarTaskId,
          s.categoryId,
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
    return lines.join("\n");
  }
}
