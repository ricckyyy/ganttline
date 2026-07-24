import { describe, it, expect } from "vitest";
import type { Task } from "../types";
import { visibleRows, rollup, makeTask } from "./tree";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
    parentId: null,
    order: 0,
    name: "",
    startDate: null,
    endDate: null,
    progress: 0,
    assignee: "",
    note: "",
    collapsed: false,
    ...over,
  };
}

describe("tree", () => {
  const tasks: Task[] = [
    T({ id: "a", name: "設計", order: 0 }),
    T({ id: "a1", name: "画面設計", parentId: "a", order: 0, startDate: "2026-07-21", endDate: "2026-07-23", progress: 80 }),
    T({ id: "a2", name: "DB設計", parentId: "a", order: 1, startDate: "2026-07-23", endDate: "2026-07-25", progress: 0 }),
    T({ id: "b", name: "実装", order: 1, startDate: "2026-07-26", endDate: "2026-07-28", progress: 0 }),
  ];

  it("visibleRows returns DFS order with depth", () => {
    const rows = visibleRows(tasks);
    expect(rows.map((r) => r.task.id)).toEqual(["a", "a1", "a2", "b"]);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 1, 0]);
    expect(rows[0].hasChildren).toBe(true);
    expect(rows[3].hasChildren).toBe(false);
  });

  it("parent rolls up min start / max end / duration-weighted progress", () => {
    const agg = rollup(tasks, tasks[0]);
    expect(agg.start).toBe("2026-07-21");
    expect(agg.end).toBe("2026-07-25");
    // (80*3 + 0*3) / 6 = 40
    expect(agg.progress).toBe(40);
  });

  it("collapsed parent hides children when respectCollapsed", () => {
    const t2 = tasks.map((t) => (t.id === "a" ? { ...t, collapsed: true } : t));
    expect(visibleRows(t2).map((r) => r.task.id)).toEqual(["a", "b"]);
    expect(visibleRows(t2, false).map((r) => r.task.id)).toEqual(["a", "a1", "a2", "b"]);
  });

  it("duration is inclusive day count, null when dates missing", () => {
    const rows = visibleRows(tasks);
    expect(rows[1].duration).toBe(3);
    expect(visibleRows([T({ id: "x" })])[0].duration).toBeNull();
  });

  it("makeTask creates blank task", () => {
    const t = makeTask("p1", null);
    expect(t.projectId).toBe("p1");
    expect(t.startDate).toBeNull();
    expect(t.progress).toBe(0);
  });

  it("does not hang on cyclic parentId data", () => {
    const cyclic: Task[] = [
      T({ id: "x", parentId: "y" }),
      T({ id: "y", parentId: "x" }),
    ];
    expect(visibleRows(cyclic)).toEqual([]);
    const rollupResult = rollup(cyclic, cyclic[0]);
    expect(rollupResult).toBeDefined();
    expect(rollupResult.start).toBeNull();
    expect(rollupResult.end).toBeNull();
    expect(rollupResult.progress).toBe(0);
  });
});
