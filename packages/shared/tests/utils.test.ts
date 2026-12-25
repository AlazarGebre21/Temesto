import { describe, expect, it } from "vitest";
import { parseYouTubeVideoId, splitSessionByLocalDate, toLocalDateKey } from "../src/index.js";

describe("parseYouTubeVideoId", () => {
  it("extracts valid IDs from standard URL formats", () => {
    expect(parseYouTubeVideoId("https://www.youtube.com/watch?v=jfKfPfyJRdk")).toBe("jfKfPfyJRdk");
    expect(parseYouTubeVideoId("https://youtu.be/jfKfPfyJRdk?t=30")).toBe("jfKfPfyJRdk");
    expect(parseYouTubeVideoId("https://www.youtube.com/embed/jfKfPfyJRdk")).toBe("jfKfPfyJRdk");
    expect(parseYouTubeVideoId("https://youtube.com/shorts/jfKfPfyJRdk")).toBe("jfKfPfyJRdk");
    expect(parseYouTubeVideoId("https://www.youtube-nocookie.com/embed/jfKfPfyJRdk")).toBe(
      "jfKfPfyJRdk",
    );
  });

  it("rejects non-YouTube URLs and unsafe schemes", () => {
    expect(parseYouTubeVideoId("javascript:alert(1)")).toBeNull();
    expect(parseYouTubeVideoId("https://evil.com/watch?v=jfKfPfyJRdk")).toBeNull();
    expect(parseYouTubeVideoId("https://youtube.com/watch?v=too-short")).toBeNull();
    expect(parseYouTubeVideoId("")).toBeNull();
  });
});

describe("time helpers", () => {
  it("converts UTC timestamps to the user's local date key", () => {
    const utc = new Date("2026-12-24T22:30:00.000Z");
    expect(toLocalDateKey(utc, "UTC")).toBe("2026-12-24");
    expect(toLocalDateKey(utc, "Africa/Addis_Ababa")).toBe("2026-12-25"); // UTC+3
  });

  it("splits a midnight-crossing session proportionally across two local dates", () => {
    const start = new Date("2026-12-24T23:45:00.000Z");
    const end = new Date("2026-12-25T00:30:00.000Z"); // 45 min total (15 + 30)
    const slices = splitSessionByLocalDate(start, end, 45 * 60, "UTC");
    expect(slices).toHaveLength(2);
    expect(slices[0]!.localDate).toBe("2026-12-24");
    expect(slices[1]!.localDate).toBe("2026-12-25");
    expect(slices[0]!.seconds).toBeCloseTo(15 * 60, -1);
    expect(slices[0]!.seconds + slices[1]!.seconds).toBe(45 * 60);
  });
});
