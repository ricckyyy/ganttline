import { describe, it, expect } from "vitest";
import { isDelayed } from "./delay";

describe("isDelayed", () => {
  // 期間: 7/21〜7/25 (5日間)
  it("not delayed before start", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 0, "2026-07-20")).toBe(false);
  });
  it("delayed when progress behind expected", () => {
    // 7/23時点: 経過3日/5日 = あるべき60% > 実際40% → 遅れ
    expect(isDelayed("2026-07-21", "2026-07-25", 40, "2026-07-23")).toBe(true);
  });
  it("not delayed when on track", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 60, "2026-07-23")).toBe(false);
    expect(isDelayed("2026-07-21", "2026-07-25", 80, "2026-07-23")).toBe(false);
  });
  it("completed task is never delayed", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 100, "2026-08-01")).toBe(false);
  });
  it("past-due incomplete task is delayed", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 90, "2026-08-01")).toBe(true);
  });
  it("missing dates are never delayed", () => {
    expect(isDelayed(null, "2026-07-25", 0, "2026-07-23")).toBe(false);
    expect(isDelayed("2026-07-21", null, 0, "2026-07-23")).toBe(false);
  });
});
