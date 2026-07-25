import { describe, it, expect } from "vitest";
import { serializeBackup, parseBackup } from "./backup";
import type { Project, Task } from "../types";

const project: Project = {
  id: "p1",
  name: "P",
  startDate: "2026-07-01",
  endDate: "2026-08-31",
  createdAt: "c",
  updatedAt: "u",
};
const task: Task = {
  id: "t1",
  projectId: "p1",
  parentId: null,
  order: 0,
  name: "t",
  startDate: null,
  endDate: null,
  progress: 0,
  assignee: "",
  note: "",
  collapsed: false,
};

describe("backup", () => {
  it("round-trips", () => {
    const json = serializeBackup({ projects: [project], tasks: [task] });
    const parsed = parseBackup(json);
    expect(parsed.projects).toEqual([project]);
    expect(parsed.tasks).toEqual([task]);
  });

  it("rejects invalid json", () => {
    expect(() => parseBackup("not json")).toThrow();
    expect(() => parseBackup(JSON.stringify({ foo: 1 }))).toThrow("形式が不正");
  });
});
