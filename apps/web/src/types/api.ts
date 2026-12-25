import type { CalendarTaskStatus, MusicSourceType } from "@temesto/shared";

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
