import { apiFetch, ApiClientError } from "./api";
import type { SessionSavePayload } from "../features/timer/timerEngine";

const OUTBOX_STORAGE_KEY = "temesto_session_outbox_v1";

function readOutbox(): SessionSavePayload[] {
  try {
    const raw = localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SessionSavePayload[]) : [];
  } catch {
    return [];
  }
}

function writeOutbox(items: SessionSavePayload[]): void {
  try {
    localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors in restricted browsers
  }
}

export function enqueueFocusSession(payload: SessionSavePayload): void {
  const existing = readOutbox();
  if (existing.some((item) => item.id === payload.id)) return;
  writeOutbox([...existing, payload]);
}

let flushingPromise: Promise<number> | null = null;

/**
 * Flushes queued focus sessions to POST /api/sessions idempotently.
 * Returns number of newly synced sessions.
 */
export async function flushSessionOutbox(): Promise<number> {
  if (flushingPromise) return flushingPromise;

  flushingPromise = (async () => {
    const items = readOutbox();
    if (items.length === 0) return 0;

    const remaining: SessionSavePayload[] = [];
    let syncedCount = 0;

    for (const item of items) {
      try {
        await apiFetch("/api/sessions", {
          method: "POST",
          body: JSON.stringify(item),
        });
        syncedCount += 1;
      } catch (err) {
        // Drop unrecoverable validation errors; keep network/5xx/401 errors for retry
        if (err instanceof ApiClientError && (err.status === 400 || err.status === 404)) {
          continue;
        }
        remaining.push(item);
      }
    }

    writeOutbox(remaining);
    return syncedCount;
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
}

export function getOutboxCount(): number {
  return readOutbox().length;
}
