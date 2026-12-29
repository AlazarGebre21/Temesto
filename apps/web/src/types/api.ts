import type { CalendarTaskStatus, MusicSourceType, ThoughtStatus } from "@temesto/shared";

export interface CategoryItem {
  id: string;
  name: string;
  color: string;
  isArchived: boolean;
}

export interface CalendarTaskItem {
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

export interface MusicTrackItem {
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

export interface ThoughtNoteItem {
  id: string;
  content: string;
  status: ThoughtStatus;
  createdAt: string;
  resolvedAt: string | null;
}

export interface PlannerBoardMeta {
  id: string;
  title: string;
  schemaVersion: number;
  version: number;
  updatedAt: string;
  createdAt: string;
}

export interface PlannerBoardDetail extends PlannerBoardMeta {
  sceneData: {
    schemaVersion: number;
    engine?: string;
    elements: Array<Record<string, unknown>>;
  };
}
