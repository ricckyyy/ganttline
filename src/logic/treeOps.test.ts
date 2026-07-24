import { describe, it, expect } from "vitest";
import type { Task } from "../types";
import {
  insertSibling,
  deleteSubtree,
  moveTask,
  indentTask,
  outdentTask,
  makeTask,
  visibleRows,
} from "./tree";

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

const base = (): Task[] => [
  T({ id: "a", order: 0 }),
  T({ id: "a1", parentId: "a", order: 0 }),
  T({ id: "a2", parentId: "a", order: 1 }),
  T({ id: "b", order: 1 }),
];

const ids = (tasks: Task[]) => visibleRows(tasks).map((r) => r.task.id);

describe("tree operations", () => {
  it("insertSibling above/below", () => {
    const nt = { ...makeTask("p1", null), id: "new" };
    expect(ids(insertSibling(base(), "a2", "below", nt))).toEqual(["a", "a1", "a2", "new", "b"]);
    expect(ids(insertSibling(base(), "a", "above", { ...nt }))).toEqual(["new", "a", "a1", "a2", "b"]);
  });

  it("inserted sibling inherits target's parent", () => {
    const nt = { ...makeTask("p1", null), id: "new" };
    const next = insertSibling(base(), "a1", "below", nt);
    expect(next.find((t) => t.id === "new")!.parentId).toBe("a");
  });

  it("deleteSubtree removes descendants", () => {
    expect(ids(deleteSubtree(base(), "a"))).toEqual(["b"]);
    expect(ids(deleteSubtree(base(), "a1"))).toEqual(["a", "a2", "b"]);
  });

  it("moveTask reorders across parents", () => {
    expect(ids(moveTask(base(), "b", "a1", "above"))).toEqual(["a", "b", "a1", "a2"]);
    expect(moveTask(base(), "b", "a1", "above").find((t) => t.id === "b")!.parentId).toBe("a");
  });

  it("moveTask into own subtree is a no-op", () => {
    expect(ids(moveTask(base(), "a", "a1", "below"))).toEqual(["a", "a1", "a2", "b"]);
  });

  it("indentTask makes task child of previous sibling", () => {
    const next = indentTask(base(), "b");
    expect(next.find((t) => t.id === "b")!.parentId).toBe("a");
    expect(ids(next)).toEqual(["a", "a1", "a2", "b"]);
    // 先頭行(前の兄弟なし)は無変化
    expect(indentTask(base(), "a")).toEqual(base());
  });

  it("outdentTask moves task after its parent", () => {
    const next = outdentTask(base(), "a1");
    expect(next.find((t) => t.id === "a1")!.parentId).toBeNull();
    expect(ids(next)).toEqual(["a", "a2", "a1", "b"]);
    expect(outdentTask(base(), "b")).toEqual(base());
  });
});
