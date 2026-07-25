import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { db } from "../db/db";
import { useStore, SAVE_DEBOUNCE_MS } from "./useStore";
import { makeTask } from "../logic/tree";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  useStore.setState({
    projects: [],
    currentProjectId: null,
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("useStore", () => {
  it("init creates a sample project when db is empty", async () => {
    await useStore.getState().init();
    const s = useStore.getState();
    expect(s.projects).toHaveLength(1);
    expect(s.projects[0].name).toBe("サンプルプロジェクト");
    expect(s.currentProjectId).toBe(s.projects[0].id);
    expect(s.tasks.length).toBeGreaterThan(0);
  });

  it("applyTasks pushes undo history and undo/redo restores", async () => {
    await useStore.getState().init();
    const before = useStore.getState().tasks;
    const t = makeTask(useStore.getState().currentProjectId!, null);
    useStore.getState().applyTasks([...before, { ...t, name: "added" }]);
    expect(useStore.getState().tasks).toHaveLength(before.length + 1);

    useStore.getState().undo();
    expect(useStore.getState().tasks).toHaveLength(before.length);

    useStore.getState().redo();
    expect(useStore.getState().tasks).toHaveLength(before.length + 1);
  });

  it("updateTask patches one task", async () => {
    await useStore.getState().init();
    const id = useStore.getState().tasks[0].id;
    useStore.getState().updateTask(id, { name: "renamed", progress: 50 });
    const t = useStore.getState().tasks.find((x) => x.id === id)!;
    expect(t.name).toBe("renamed");
    expect(t.progress).toBe(50);
  });

  it("applyTasks persists to db after debounce", async () => {
    // 注意: init()はIndexedDB(fake-indexeddb)を使うため、fake timers有効化より前に済ませる
    await useStore.getState().init();
    vi.useFakeTimers();
    const pid = useStore.getState().currentProjectId!;
    const t = { ...makeTask(pid, null), name: "persisted" };
    useStore.getState().applyTasks([...useStore.getState().tasks, t]);
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS + 50);
    vi.useRealTimers();
    const saved = await db.tasks.where("projectId").equals(pid).toArray();
    expect(saved.some((x) => x.name === "persisted")).toBe(true);
  });

  it("createProject switches to the new project", async () => {
    await useStore.getState().init();
    await useStore.getState().createProject("新案件");
    const s = useStore.getState();
    expect(s.projects).toHaveLength(2);
    expect(s.projects.find((p) => p.id === s.currentProjectId)!.name).toBe("新案件");
  });

  it("flushes pending save before switching projects", async () => {
    await useStore.getState().init();
    const pidA = useStore.getState().currentProjectId!;
    const t = { ...makeTask(pidA, null), name: "unsaved-edit" };
    useStore.getState().applyTasks([...useStore.getState().tasks, t]);
    // デバウンス満了を待たずに即切替
    await useStore.getState().createProject("B");
    const savedA = await db.tasks.where("projectId").equals(pidA).toArray();
    expect(savedA.some((x) => x.name === "unsaved-edit")).toBe(true);
  });

  it("updateProjectStatuses persists custom statuses", async () => {
    await useStore.getState().init();
    const pid = useStore.getState().currentProjectId!;
    await useStore.getState().updateProjectStatuses(pid, [
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
    const p = useStore.getState().projects.find((x) => x.id === pid)!;
    expect(p.statuses).toEqual([
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
    const saved = await db.projects.get(pid);
    expect(saved!.statuses).toEqual([
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
  });
});
