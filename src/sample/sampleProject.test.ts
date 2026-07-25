import { describe, it, expect } from "vitest";
import { createSampleData } from "./sampleProject";
import { visibleRows } from "../logic/tree";

describe("createSampleData", () => {
  it("creates project with hierarchical tasks", () => {
    const { project, tasks } = createSampleData();
    expect(project.name).toBe("サンプルプロジェクト");
    const rows = visibleRows(tasks);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    expect(rows.some((r) => r.depth > 0)).toBe(true);
    expect(tasks.every((t) => t.projectId === project.id)).toBe(true);
  });
  it("includes an in-progress (delayed) example", () => {
    const { tasks } = createSampleData();
    expect(tasks.some((t) => t.progress > 0 && t.progress < 100)).toBe(true);
  });
});
