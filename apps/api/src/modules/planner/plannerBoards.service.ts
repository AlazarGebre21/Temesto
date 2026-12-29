import type { Prisma, PrismaClient } from "@prisma/client";
import { AppError } from "../../lib/errors.js";

export interface PlannerBoardMetaResponse {
  id: string;
  title: string;
  schemaVersion: number;
  version: number;
  updatedAt: string;
  createdAt: string;
}

export interface PlannerBoardDetailResponse extends PlannerBoardMetaResponse {
  sceneData: unknown;
}

const EMPTY_EXCALIDRAW_SCENE = {
  schemaVersion: 2,
  engine: "excalidraw",
  elements: [],
};

const MAX_SCENE_BYTES = 5 * 1024 * 1024; // 5 MB safety limit per board

function toMeta(row: {
  id: string;
  title: string;
  schemaVersion: number;
  version: number;
  updatedAt: Date;
  createdAt: Date;
}): PlannerBoardMetaResponse {
  return {
    id: row.id,
    title: row.title,
    schemaVersion: row.schemaVersion,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export class PlannerBoardsService {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Returns metadata only (explicitly excludes sceneData so board menus stay fast at scale).
   */
  async listOrSeed(userId: string): Promise<PlannerBoardMetaResponse[]> {
    const existing = await this.prisma.plannerBoard.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        schemaVersion: true,
        version: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    if (existing.length > 0) return existing.map(toMeta);

    const created = await this.prisma.plannerBoard.create({
      data: {
        userId,
        title: "Untitled board",
        sceneData: EMPTY_EXCALIDRAW_SCENE,
        schemaVersion: 2,
        version: 1,
      },
      select: {
        id: true,
        title: true,
        schemaVersion: true,
        version: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    return [toMeta(created)];
  }

  async getById(userId: string, id: string): Promise<PlannerBoardDetailResponse> {
    const board = await this.prisma.plannerBoard.findFirst({
      where: { id, userId },
    });
    if (!board) {
      throw new AppError(404, "BOARD_NOT_FOUND", "Planner board not found");
    }
    return {
      ...toMeta(board),
      sceneData: board.sceneData,
    };
  }

  async create(userId: string, title: string): Promise<PlannerBoardDetailResponse> {
    const board = await this.prisma.plannerBoard.create({
      data: {
        userId,
        title,
        sceneData: EMPTY_EXCALIDRAW_SCENE,
        schemaVersion: 2,
        version: 1,
      },
    });
    return {
      ...toMeta(board),
      sceneData: board.sceneData,
    };
  }

  async rename(userId: string, id: string, title: string): Promise<PlannerBoardMetaResponse> {
    const existing = await this.prisma.plannerBoard.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "BOARD_NOT_FOUND", "Planner board not found");
    }
    const updated = await this.prisma.plannerBoard.update({
      where: { id },
      data: { title },
      select: {
        id: true,
        title: true,
        schemaVersion: true,
        version: true,
        updatedAt: true,
        createdAt: true,
      },
    });
    return toMeta(updated);
  }

  /**
   * Saves drawing content ONLY with optimistic concurrency control (version check).
   * Returns 409 Conflict if another tab updated the board since expectedVersion.
   */
  async saveScene(
    userId: string,
    id: string,
    expectedVersion: number,
    scene: { schemaVersion: number; engine?: string; elements: unknown[] },
  ): Promise<PlannerBoardMetaResponse> {
    const serializedBytes = Buffer.byteLength(JSON.stringify(scene), "utf8");
    if (serializedBytes > MAX_SCENE_BYTES) {
      throw new AppError(413, "BOARD_TOO_LARGE", "Board drawing exceeds the 5 MB size limit");
    }

    const updatedCount = await this.prisma.plannerBoard.updateMany({
      where: {
        id,
        userId,
        version: expectedVersion,
      },
      data: {
        sceneData: scene as Prisma.InputJsonValue,
        schemaVersion: scene.schemaVersion,
        version: { increment: 1 },
      },
    });

    if (updatedCount.count === 0) {
      const exists = await this.prisma.plannerBoard.findFirst({
        where: { id, userId },
        select: { id: true, version: true },
      });
      if (!exists) {
        throw new AppError(404, "BOARD_NOT_FOUND", "Planner board not found");
      }
      throw new AppError(
        409,
        "BOARD_VERSION_CONFLICT",
        "This board was updated in another tab. Reload to get the latest drawing.",
        { currentVersion: exists.version },
      );
    }

    const refreshed = await this.prisma.plannerBoard.findFirstOrThrow({
      where: { id, userId },
      select: {
        id: true,
        title: true,
        schemaVersion: true,
        version: true,
        updatedAt: true,
        createdAt: true,
      },
    });

    return toMeta(refreshed);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.plannerBoard.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "BOARD_NOT_FOUND", "Planner board not found");
    }
    await this.prisma.plannerBoard.delete({ where: { id } });
  }
}
