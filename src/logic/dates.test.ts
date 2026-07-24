import { describe, it, expect } from "vitest";
import { addDays, diffDays, eachDay, isWeekend, parseDateInput } from "./dates";

describe("dates", () => {
  it("addDays crosses month boundary", () => {
    expect(addDays("2026-07-31", 1)).toBe("2026-08-01");
    expect(addDays("2026-08-01", -1)).toBe("2026-07-31");
  });
  it("diffDays returns b minus a in days", () => {
    expect(diffDays("2026-07-21", "2026-07-25")).toBe(4);
    expect(diffDays("2026-07-25", "2026-07-21")).toBe(-4);
  });
  it("eachDay is inclusive", () => {
    expect(eachDay("2026-07-30", "2026-08-01")).toEqual(["2026-07-30", "2026-07-31", "2026-08-01"]);
  });
  it("isWeekend detects Sat/Sun", () => {
    expect(isWeekend("2026-07-25")).toBe(true); // Sat
    expect(isWeekend("2026-07-26")).toBe(true); // Sun
    expect(isWeekend("2026-07-24")).toBe(false); // Fri
  });
  it("parseDateInput accepts ISO, slash, short form", () => {
    expect(parseDateInput("2026-07-23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("2026/07/23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("7/23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("07-23", 2026)).toBe("2026-07-23");
  });
  it("parseDateInput rejects invalid input", () => {
    expect(parseDateInput("abc", 2026)).toBeNull();
    expect(parseDateInput("13/45", 2026)).toBeNull();
  });
});
