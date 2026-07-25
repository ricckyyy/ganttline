import { describe, it, expect } from "vitest";
import type { RowView } from "../../logic/tree";
import type { Task } from "../../types";
import { cellText, isReadonly } from "./columns";

function row(over: Partial<RowView> = {}): RowView {
  const task: Task = {
    id: "t1",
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
  };
  return {
    task,
    depth: 0,
    hasChildren: false,
    start: null,
    end: null,
    progress: 0,
    duration: null,
    ...over,
  };
}

describe("columns: status", () => {
  it("status column is always readonly", () => {
    expect(isReadonly(row({ hasChildren: false }), "status")).toBe(true);
    expect(isReadonly(row({ hasChildren: true }), "status")).toBe(true);
  });

  it("cellText for status uses default statuses when none passed", () => {
    expect(cellText(row({ progress: 0 }), "status")).toBe("未着手");
    expect(cellText(row({ progress: 50 }), "status")).toBe("実施中");
    expect(cellText(row({ progress: 100 }), "status")).toBe("完了");
  });

  it("cellText for status uses custom statuses when passed", () => {
    const custom = [
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ];
    expect(cellText(row({ progress: 50 }), "status", custom)).toBe("Todo");
    expect(cellText(row({ progress: 100 }), "status", custom)).toBe("Done");
  });
});
