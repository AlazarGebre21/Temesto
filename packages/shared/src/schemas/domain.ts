import { z } from "zod";

export const calendarTaskStatusSchema = z.enum(["planned", "completed", "skipped"]);
export const timerModeSchema = z.enum(["pomodoro", "countdown", "stopwatch"]);
export const sessionStatusSchema = z.enum(["completed", "interrupted", "abandoned"]);
export const musicSourceTypeSchema = z.enum(["default", "upload", "youtube"]);
export const thoughtStatusSchema = z.enum(["open", "resolved"]);

export const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format");

export const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code"),
});

export const createCalendarTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  categoryId: z.string().uuid().nullable().optional(),
  notes: z.string().max(4000).nullable().optional(),
  scheduledDate: dateStringSchema,
  startTime: timeStringSchema.nullable().optional(),
  allocatedMin: z.number().int().min(1).max(1440),
  status: calendarTaskStatusSchema.optional(),
});

export const updateCalendarTaskSchema = createCalendarTaskSchema.partial();

export const createYouTubeTrackSchema = z.object({
  url: z.string().trim().min(1).max(500),
  title: z.string().trim().min(1).max(120).optional(),
});

export const createFocusSessionSchema = z.object({
  id: z.string().uuid(), // Client-generated for idempotent retries
  calendarTaskId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  mode: timerModeSchema,
  status: sessionStatusSchema,
  plannedDurationSec: z.number().int().positive().max(86400).nullable().optional(),
  actualDurationSec: z.number().int().min(1).max(86400),
  startedAt: z.string().datetime(),
  endedAt: z.string().datetime(),
});

export const createThoughtNoteSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

export const updateThoughtNoteSchema = z.object({
  content: z.string().trim().min(1).max(2000).optional(),
  status: thoughtStatusSchema.optional(),
});

// Minimal Planner Board scene schema — drawing elements ONLY (no transient UI state)
export const plannerElementBaseSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().finite(),
  y: z.number().finite(),
  strokeColor: z.string().max(32),
  fillColor: z.string().max(32).optional(),
  strokeWidth: z.number().finite().min(0.5).max(32).optional(),
  zIndex: z.number().int(),
});

export const plannerElementSchema = z.discriminatedUnion("type", [
  plannerElementBaseSchema.extend({
    type: z.enum(["rectangle", "ellipse", "diamond", "sticky"]),
    width: z.number().finite().min(1),
    height: z.number().finite().min(1),
    text: z.string().max(4000).optional(),
  }),
  plannerElementBaseSchema.extend({
    type: z.literal("text"),
    width: z.number().finite().min(1).optional(),
    height: z.number().finite().min(1).optional(),
    text: z.string().max(4000),
    fontSize: z.number().finite().min(8).max(128).optional(),
  }),
  plannerElementBaseSchema.extend({
    type: z.enum(["arrow", "line"]),
    x2: z.number().finite(),
    y2: z.number().finite(),
  }),
  plannerElementBaseSchema.extend({
    type: z.literal("pen"),
    points: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(1).max(5000),
  }),
]);

export const plannerSceneSchema = z.object({
  schemaVersion: z.literal(1),
  elements: z.array(plannerElementSchema).max(5000),
});

export const savePlannerSceneSchema = z.object({
  expectedVersion: z.number().int().positive(),
  scene: plannerSceneSchema,
});

export const createPlannerBoardSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

export const updatePlannerBoardSchema = z.object({
  title: z.string().trim().min(1).max(120),
});

// Excalidraw drawing-only scene schema (strips transient UI/selection/viewport state)
export const excalidrawDrawingSceneSchema = z.object({
  schemaVersion: z.literal(2),
  engine: z.literal("excalidraw"),
  elements: z.array(z.record(z.string(), z.unknown())).max(10000),
});

export const saveExcalidrawSceneSchema = z.object({
  expectedVersion: z.number().int().positive(),
  scene: z.union([excalidrawDrawingSceneSchema, plannerSceneSchema]),
});

export type CalendarTaskStatus = z.infer<typeof calendarTaskStatusSchema>;
export type TimerMode = z.infer<typeof timerModeSchema>;
export type SessionStatus = z.infer<typeof sessionStatusSchema>;
export type MusicSourceType = z.infer<typeof musicSourceTypeSchema>;
export type ThoughtStatus = z.infer<typeof thoughtStatusSchema>;
export type PlannerElement = z.infer<typeof plannerElementSchema>;
export type PlannerScene = z.infer<typeof plannerSceneSchema>;
export type ExcalidrawDrawingScene = z.infer<typeof excalidrawDrawingSceneSchema>;
