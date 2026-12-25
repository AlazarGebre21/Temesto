import { describe, expect, it } from "vitest";
import { layoutTimedBlocks } from "../src/features/calendar/calendarLayout";

describe("layoutTimedBlocks", () => {
  it("gives non-overlapping tasks full width (colCount = 1)", () => {
    const out = layoutTimedBlocks([
      { id: "a", startTime: "09:00", allocatedMin: 60 },
      { id: "b", startTime: "10:00", allocatedMin: 60 },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ colIndex: 0, colCount: 1 });
    expect(out[1]).toMatchObject({ colIndex: 0, colCount: 1 });
  });

  it("splits overlapping clusters into equal columns without colliding", () => {
    const out = layoutTimedBlocks([
      { id: "a", startTime: "09:00", allocatedMin: 90 },
      { id: "b", startTime: "09:30", allocatedMin: 60 },
      { id: "c", startTime: "10:00", allocatedMin: 30 },
      { id: "d", startTime: "13:00", allocatedMin: 45 },
    ]);

    const byId = new Map(out.map((item) => [item.task.id, item]));
    expect(byId.get("a")?.colCount).toBe(3);
    expect(byId.get("b")?.colCount).toBe(3);
    expect(byId.get("c")?.colCount).toBe(3);
    expect(new Set([byId.get("a")?.colIndex, byId.get("b")?.colIndex, byId.get("c")?.colIndex]).size).toBe(3);
    expect(byId.get("d")).toMatchObject({ colIndex: 0, colCount: 1 });
  });
});
