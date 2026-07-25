import { describe, it, expect } from "vitest";
import { statusLabel } from "./status";

describe("statusLabel", () => {
  it("returns 未着手 at 0%", () => {
    expect(statusLabel(0)).toBe("未着手");
  });
  it("returns 実施中 at 1%", () => {
    expect(statusLabel(1)).toBe("実施中");
  });
  it("returns 実施中 at 49%", () => {
    expect(statusLabel(49)).toBe("実施中");
  });
  it("returns 実施中 at 99%", () => {
    expect(statusLabel(99)).toBe("実施中");
  });
  it("returns 完了 at 100%", () => {
    expect(statusLabel(100)).toBe("完了");
  });
  it("uses custom statuses when provided", () => {
    const custom = [
      { threshold: 0, label: "Todo" },
      { threshold: 50, label: "Doing" },
      { threshold: 100, label: "Done" },
    ];
    expect(statusLabel(50, custom)).toBe("Doing");
    expect(statusLabel(49, custom)).toBe("Todo");
  });
  it("falls back to default when statuses is an empty array", () => {
    expect(statusLabel(50, [])).toBe("実施中");
  });
  it("returns empty string when no rule's threshold is met", () => {
    expect(statusLabel(5, [{ threshold: 10, label: "X" }])).toBe("");
  });
});
