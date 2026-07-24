import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { TaskGrid } from "./TaskGrid";
import { commitCellEdit } from "./columns";
import { visibleRows, deleteSubtree } from "../../logic/tree";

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

beforeEach(() => {
  useStore.setState({
    projects: [
      {
        id: "p1",
        name: "P",
        startDate: "2026-07-01",
        endDate: "2026-08-31",
        createdAt: "",
        updatedAt: "",
      },
    ],
    currentProjectId: "p1",
    tasks: [
      T({ id: "a", name: "設計", order: 0, startDate: "2026-07-21", endDate: "2026-07-25", progress: 40 }),
      T({ id: "b", name: "実装", order: 1 }),
    ],
    selection: { row: 0, col: 0 },
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("TaskGrid keyboard", () => {
  it("arrow keys move selection", () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    expect(useStore.getState().selection).toEqual({ row: 1, col: 0 });
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    expect(useStore.getState().selection).toEqual({ row: 1, col: 1 });
    fireEvent.keyDown(grid, { key: "ArrowUp" });
    fireEvent.keyDown(grid, { key: "ArrowUp" }); // clamp at 0
    expect(useStore.getState().selection).toEqual({ row: 0, col: 1 });
  });

  it("typing starts editing and Enter commits then moves down", async () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "画" });
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "面設計{Enter}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe("画面設計");
    expect(useStore.getState().selection).toEqual({ row: 1, col: 0 });
  });

  it("Escape cancels editing", async () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "F2" });
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "xxx{Escape}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe("設計");
    expect(useStore.getState().editing).toBeNull();
  });

  it("Delete clears cell value", () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // col1 = startDate
    fireEvent.keyDown(grid, { key: "Delete" });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBeNull();
  });

  it("does not crash on keyboard operation after deleting the last row", () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowDown" }); // select last row (row 1)
    expect(useStore.getState().selection).toEqual({ row: 1, col: 0 });

    act(() => {
      useStore.getState().applyTasks(deleteSubtree(useStore.getState().tasks, "b"));
    });

    expect(() => {
      fireEvent.keyDown(grid, { key: "ArrowDown" });
      fireEvent.keyDown(grid, { key: "F2" });
    }).not.toThrow();

    expect(useStore.getState().selection).toEqual({ row: 0, col: 0 });
  });

  it("Ctrl+Z works globally without grid focus", () => {
    render(<TaskGrid />);
    const before = useStore.getState().tasks;
    useStore.getState().updateTask("a", { name: "変更後" });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe("変更後");
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe(before.find((t) => t.id === "a")!.name);
  });
});

describe("commitCellEdit", () => {
  const row = () => visibleRows(useStore.getState().tasks)[0];

  it("parses date input", () => {
    expect(commitCellEdit(row(), "startDate", "7/22", 2026)).toEqual({ patch: { startDate: "2026-07-22" } });
  });
  it("rejects invalid date", () => {
    expect(commitCellEdit(row(), "startDate", "abc", 2026)).toEqual({ error: "invalid" });
  });
  it("warns when start exceeds end but keeps value", () => {
    const r = commitCellEdit(row(), "startDate", "2026-08-01", 2026);
    expect(r).toMatchObject({ patch: { startDate: "2026-08-01" } });
    expect("warning" in r).toBe(true);
  });
  it("clamps progress to 0-100 and rejects non-numeric", () => {
    expect(commitCellEdit(row(), "progress", "150", 2026)).toEqual({ patch: { progress: 100 } });
    expect(commitCellEdit(row(), "progress", "abc", 2026)).toEqual({ error: "invalid" });
  });
  it("empty date clears", () => {
    expect(commitCellEdit(row(), "startDate", "", 2026)).toEqual({ patch: { startDate: null } });
  });
});
