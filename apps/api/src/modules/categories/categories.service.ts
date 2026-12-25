import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../lib/errors.js";

const DEFAULT_CATEGORIES = [
  { name: "Design", color: "#7fd493" },
  { name: "Study", color: "#e8c468" },
  { name: "Writing", color: "#a98ce8" },
  { name: "Admin", color: "#e88c74" },
];

export interface CategoryResponse {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
}

export class CategoriesService {
  constructor(private readonly prisma: PrismaClient) {}

  async listOrSeed(userId: string): Promise<CategoryResponse[]> {
    const existing = await this.prisma.category.findMany({
      where: { userId, isArchived: false },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, color: true, isArchived: true },
    });

    if (existing.length > 0) return existing;

    // Seed the 4 clean default categories matching Temesጦ design on first load
    const totalCount = await this.prisma.category.count({ where: { userId } });
    if (totalCount === 0) {
      await this.prisma.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ userId, name: c.name, color: c.color })),
        skipDuplicates: true,
      });
      return this.prisma.category.findMany({
        where: { userId, isArchived: false },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, color: true, isArchived: true },
      });
    }

    return existing;
  }

  async create(userId: string, input: { name: string; color: string }): Promise<CategoryResponse> {
    const existing = await this.prisma.category.findFirst({
      where: { userId, name: input.name },
    });
    if (existing) {
      throw new AppError(409, "CATEGORY_EXISTS", "A category with this name already exists");
    }

    return this.prisma.category.create({
      data: { userId, name: input.name, color: input.color },
      select: { id: true, name: true, color: true, isArchived: true },
    });
  }

  async update(
    userId: string,
    id: string,
    input: { name?: string; color?: string; isArchived?: boolean },
  ): Promise<CategoryResponse> {
    const found = await this.prisma.category.findFirst({ where: { id, userId } });
    if (!found) {
      throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
      },
      select: { id: true, name: true, color: true, isArchived: true },
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    const found = await this.prisma.category.findFirst({ where: { id, userId } });
    if (!found) {
      throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found");
    }
    await this.prisma.category.delete({ where: { id } });
  }
}
