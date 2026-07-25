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

describe("TaskGrid date cells", () => {
  const dateInput = (c: HTMLElement) => c.querySelector('input[type="date"]') as HTMLInputElement | null;

  it("shows a date input when editing a date cell via F2", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // col1 = startDate
    fireEvent.keyDown(grid, { key: "F2" });
    expect(dateInput(container)).not.toBeNull();
  });

  it("picking a date commits it to the task", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    fireEvent.keyDown(grid, { key: "F2" });
    fireEvent.change(dateInput(container)!, { target: { value: "2026-07-23" } });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBe("2026-07-23");
    expect(useStore.getState().editing).toBeNull();
  });

  it("clicking the already-selected date cell starts editing", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // select startDate cell
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(3)")!; // #列+name列の次=startDate
    fireEvent.click(cell);
    expect(dateInput(container)).not.toBeNull();
  });

  it("keeps text editor when editing starts by typing", async () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    fireEvent.keyDown(grid, { key: "7" });
    expect(dateInput(container)).toBeNull();
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "/23{Enter}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBe("2026-07-23");
  });

  it("does not start editing on re-click of readonly parent date cell", () => {
    act(() => {
      useStore.getState().updateTask("b", { parentId: "a" }); // aを親化 → aの日付はreadonly
    });
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(3)")!;
    fireEvent.click(cell);
    fireEvent.click(cell);
    expect(dateInput(container)).toBeNull();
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

describe("TaskGrid status column", () => {
  it("shows computed status based on progress (default statuses)", () => {
    const { container } = render(<TaskGrid />);
    // #, 名前, 開始日, 終了日, 日数, 進捗%, ステータス → 7列目
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(7)")!;
    expect(cell.textContent).toBe("実施中"); // task "a" progress=40
  });
});
