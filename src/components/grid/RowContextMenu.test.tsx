import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { TaskGrid } from "./TaskGrid";
import { visibleRows } from "../../logic/tree";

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
      { id: "p1", name: "P", startDate: "2026-07-01", endDate: "2026-08-31", createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [T({ id: "a", name: "設計", order: 0 }), T({ id: "b", name: "実装", order: 1 })],
    selection: { row: 0, col: 0 },
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

const ids = () => visibleRows(useStore.getState().tasks).map((r) => r.task.id);

describe("RowContextMenu", () => {
  async function openMenuOnRow(rowIndex: number) {
    render(<TaskGrid />);
    const rownums = screen.getAllByText(String(rowIndex + 1), { selector: "td.rownum" });
    await userEvent.pointer({ keys: "[MouseRight]", target: rownums[0] });
  }

  it("inserts row below", async () => {
    await openMenuOnRow(0);
    await userEvent.click(screen.getByRole("button", { name: "下に行を挿入" }));
    expect(useStore.getState().tasks).toHaveLength(3);
    expect(ids()[0]).toBe("a");
    expect(ids()[2]).toBe("b");
  });

  it("deletes row", async () => {
    await openMenuOnRow(1);
    await userEvent.click(screen.getByRole("button", { name: "行を削除" }));
    expect(ids()).toEqual(["a"]);
  });

  it("indents row (子タスクにする)", async () => {
    await openMenuOnRow(1);
    await userEvent.click(screen.getByRole("button", { name: "子タスクにする" }));
    expect(useStore.getState().tasks.find((t) => t.id === "b")!.parentId).toBe("a");
  });

  it("opens menu on right-click anywhere in the row (not only rownum)", async () => {
    render(<TaskGrid />);
    await userEvent.pointer({ keys: "[MouseRight]", target: screen.getByText("設計") });
    await userEvent.click(screen.getByRole("button", { name: "下に行を挿入" }));
    expect(useStore.getState().tasks).toHaveLength(3);
    expect(ids()[0]).toBe("a");
  });
});
