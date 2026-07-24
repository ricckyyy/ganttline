import { describe, it, expect } from "vitest";
import { applyBarDrag } from "./barDrag";

describe("applyBarDrag", () => {
  it("move shifts both dates", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "move", 3)).toEqual({
      start: "2026-07-24",
      end: "2026-07-28",
    });
    expect(applyBarDrag("2026-07-21", "2026-07-25", "move", -2)).toEqual({
      start: "2026-07-19",
      end: "2026-07-23",
    });
  });
  it("resize-start changes start only, clamped to end", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-start", 2).start).toBe("2026-07-23");
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-start", 10).start).toBe("2026-07-25");
  });
  it("resize-end changes end only, clamped to start", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-end", -2).end).toBe("2026-07-23");
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-end", -10).end).toBe("2026-07-21");
  });
});
