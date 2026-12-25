export interface TimedTaskItem {
  id: string;
  startTime: string; // HH:MM
  allocatedMin: number;
}

export interface PositionedBlock<T extends TimedTaskItem> {
  task: T;
  startMin: number;
  endMin: number;
  colIndex: number;
  colCount: number;
}

export function parseTimeToMinutes(time: string): number {
  const parts = time.split(":");
  const h = Number.parseInt(parts[0] ?? "0", 10);
  const m = Number.parseInt(parts[1] ?? "0", 10);
  return h * 60 + m;
}

/**
 * Deterministic sweep-line overlap column layout (similar to Google Calendar).
 * Splits overlapping clusters into equal-width side-by-side columns.
 */
export function layoutTimedBlocks<T extends TimedTaskItem>(tasks: T[]): PositionedBlock<T>[] {
  if (tasks.length === 0) return [];

  const items = tasks
    .map((task) => {
      const startMin = parseTimeToMinutes(task.startTime);
      const endMin = Math.min(24 * 60, startMin + Math.max(20, task.allocatedMin));
      return { task, startMin, endMin };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const results: PositionedBlock<T>[] = [];
  let cluster: Array<{ task: T; startMin: number; endMin: number; colIndex: number }> = [];
  let clusterEndMax = -1;
  let colEnds: number[] = [];

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colCount = Math.max(1, colEnds.length);
    for (const c of cluster) {
      results.push({
        task: c.task,
        startMin: c.startMin,
        endMin: c.endMin,
        colIndex: c.colIndex,
        colCount,
      });
    }
    cluster = [];
    colEnds = [];
    clusterEndMax = -1;
  };

  for (const item of items) {
    if (cluster.length > 0 && item.startMin >= clusterEndMax) {
      flushCluster();
    }

    let placedCol = -1;
    for (let i = 0; i < colEnds.length; i++) {
      if (colEnds[i]! <= item.startMin) {
        placedCol = i;
        colEnds[i] = item.endMin;
        break;
      }
    }

    if (placedCol === -1) {
      placedCol = colEnds.length;
      colEnds.push(item.endMin);
    }

    cluster.push({ ...item, colIndex: placedCol });
    clusterEndMax = Math.max(clusterEndMax, item.endMin);
  }

  flushCluster();
  return results;
}
