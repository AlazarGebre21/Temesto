import type { PrismaClient } from "@prisma/client";
import type { CalendarTaskStatus } from "@temesto/shared";
import { AppError } from "../../lib/errors.js";

export interface CalendarTaskResponse {
  id: string;
  title: string;
  categoryId: string | null;
  category: { id: string; name: string; color: string } | null;
  notes: string | null;
  scheduledDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  allocatedMin: number;
  status: CalendarTaskStatus;
  loggedFocusSec: number;
  createdAt: string;
}

export interface CalendarTaskCreateInput {
  title: string;
  categoryId?: string | null;
  notes?: string | null;
  scheduledDate: string;
  startTime?: string | null;
  allocatedMin: number;
  status?: CalendarTaskStatus;
}

export type CalendarTaskUpdateInput = Partial<CalendarTaskCreateInput>;

function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toResponse(
  row: {
    id: string;
    title: string;
    categoryId: string | null;
    category: { id: string; name: string; color: string } | null;
    notes: string | null;
    scheduledDate: Date;
    startTime: string | null;
    allocatedMin: number;
    status: CalendarTaskStatus;
    createdAt: Date;
  },
  loggedFocusSec: number,
): CalendarTaskResponse {
  return {
    id: row.id,
    title: row.title,
    categoryId: row.categoryId,
    category: row.category,
    notes: row.notes,
    scheduledDate: toDateOnlyString(row.scheduledDate),
    startTime: row.startTime,
    allocatedMin: row.allocatedMin,
    status: row.status,
    loggedFocusSec,
    createdAt: row.createdAt.toISOString(),
  };
}

export class CalendarTasksService {
  constructor(private readonly prisma: PrismaClient) {}

  async listInRange(userId: string, from: string, to: string): Promise<CalendarTaskResponse[]> {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T00:00:00.000Z`);

    const tasks = await this.prisma.calendarTask.findMany({
      where: {
        userId,
        scheduledDate: {
          gte: fromDate,
          lte: toDate,
        },
      },
      include: {
        category: { select: { id: true, name: true, color: true } },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTime: "asc" }, { createdAt: "asc" }],
    });

    if (tasks.length === 0) return [];

    // Single grouped query to avoid N+1 reads for logged focus time per task
    const taskIds = tasks.map((t) => t.id);
    const focusTotals = await this.prisma.focusSession.groupBy({
      by: ["calendarTaskId"],
      where: {
        userId,
        calendarTaskId: { in: taskIds },
      },
      _sum: {
        actualDurationSec: true,
      },
    });

    const totalsMap = new Map<string, number>();
    for (const row of focusTotals) {
      if (row.calendarTaskId) {
        totalsMap.set(row.calendarTaskId, row._sum.actualDurationSec ?? 0);
      }
    }

    return tasks.map((task) => toResponse(task, totalsMap.get(task.id) ?? 0));
  }

  async getById(userId: string, id: string): Promise<CalendarTaskResponse> {
    const task = await this.prisma.calendarTask.findFirst({
      where: { id, userId },
      include: {
        category: { select: { id: true, name: true, color: true } },
      },
    });

    if (!task) {
      throw new AppError(404, "CALENDAR_TASK_NOT_FOUND", "Calendar task not found");
    }

    const agg = await this.prisma.focusSession.aggregate({
      where: { userId, calendarTaskId: task.id },
      _sum: { actualDurationSec: true },
    });

    return toResponse(task, agg._sum.actualDurationSec ?? 0);
  }

  async create(userId: string, input: CalendarTaskCreateInput): Promise<CalendarTaskResponse> {
    if (input.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: input.categoryId, userId },
        select: { id: true },
      });
      if (!cat) {
        throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
      }
    }

    const created = await this.prisma.calendarTask.create({
      data: {
        userId,
        title: input.title,
        categoryId: input.categoryId ?? null,
        notes: input.notes ?? null,
        scheduledDate: new Date(`${input.scheduledDate}T00:00:00.000Z`),
        startTime: input.startTime ?? null,
        allocatedMin: input.allocatedMin,
        status: input.status ?? "planned",
      },
      include: {
        category: { select: { id: true, name: true, color: true } },
      },
    });

    return toResponse(created, 0);
  }

  async update(
    userId: string,
    id: string,
    input: CalendarTaskUpdateInput,
  ): Promise<CalendarTaskResponse> {
    const existing = await this.prisma.calendarTask.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "CALENDAR_TASK_NOT_FOUND", "Calendar task not found");
    }

    if (input.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: input.categoryId, userId },
        select: { id: true },
      });
      if (!cat) {
        throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
      }
    }

    const updated = await this.prisma.calendarTask.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.scheduledDate !== undefined
          ? { scheduledDate: new Date(`${input.scheduledDate}T00:00:00.000Z`) }
          : {}),
        ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
        ...(input.allocatedMin !== undefined ? { allocatedMin: input.allocatedMin } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: {
        category: { select: { id: true, name: true, color: true } },
      },
    });

    const agg = await this.prisma.focusSession.aggregate({
      where: { userId, calendarTaskId: updated.id },
      _sum: { actualDurationSec: true },
    });

    return toResponse(updated, agg._sum.actualDurationSec ?? 0);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.calendarTask.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "CALENDAR_TASK_NOT_FOUND", "Calendar task not found");
    }
    await this.prisma.calendarTask.delete({ where: { id } });
  }
}
