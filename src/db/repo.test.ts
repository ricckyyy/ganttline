import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { db } from "./db";
import {
  loadProjects,
  loadTasks,
  saveProject,
  deleteProject,
  saveTasks,
  exportAll,
  importAll,
} from "./repo";
import type { Project, Task } from "../types";

const P = (id: string, createdAt: string): Project => ({
  id,
  name: "P" + id,
  startDate: "2026-07-01",
  endDate: "2026-08-31",
  createdAt,
  updatedAt: createdAt,
});

const T = (id: string, projectId: string): Task => ({
  id,
  projectId,
  parentId: null,
  order: 0,
  name: "t" + id,
  startDate: null,
  endDate: null,
  progress: 0,
  assignee: "",
  note: "",
  collapsed: false,
});

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
});

describe("repo", () => {
  it("saves and loads projects in createdAt order", async () => {
    await saveProject(P("b", "2026-07-02T00:00:00Z"));
    await saveProject(P("a", "2026-07-01T00:00:00Z"));
    const list = await loadProjects();
    expect(list.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("saveTasks deletes removed rows and upserts the rest", async () => {
    await saveTasks("p1", [T("1", "p1"), T("2", "p1")]);
    await saveTasks("p1", [{ ...T("1", "p1"), name: "renamed" }]);
    const tasks = await loadTasks("p1");
    expect(tasks).toHaveLength(1);
    expect(tasks[0].name).toBe("renamed");
  });

  it("saveTasks does not touch other projects", async () => {
    await saveTasks("p1", [T("1", "p1")]);
    await saveTasks("p2", [T("2", "p2")]);
    expect(await loadTasks("p1")).toHaveLength(1);
  });

  it("deleteProject removes project and its tasks", async () => {
    await saveProject(P("p1", "2026-07-01T00:00:00Z"));
    await saveTasks("p1", [T("1", "p1")]);
    await deleteProject("p1");
    expect(await loadProjects()).toHaveLength(0);
    expect(await loadTasks("p1")).toHaveLength(0);
  });

  it("export/import round-trips", async () => {
    await saveProject(P("p1", "2026-07-01T00:00:00Z"));
    await saveTasks("p1", [T("1", "p1")]);
    const dump = await exportAll();
    await db.projects.clear();
    await db.tasks.clear();
    await importAll(dump);
    expect(await loadProjects()).toHaveLength(1);
    expect(await loadTasks("p1")).toHaveLength(1);
  });
});
