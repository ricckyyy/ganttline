import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { GanttChart } from "./GanttChart";
import { DAY_W } from "./constants";
import { todayStr, addDays } from "../../logic/dates";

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

const today = todayStr();

beforeEach(() => {
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: today, endDate: addDays(today, 13), createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [
      // 進行中で進捗0 → 遅れ
      T({ id: "late", name: "遅れ", order: 0, startDate: addDays(today, -2), endDate: addDays(today, 2), progress: 0 }),
      // 未来タスク → 遅れではない
      T({ id: "future", name: "未来", order: 1, startDate: addDays(today, 5), endDate: addDays(today, 7), progress: 0 }),
      T({ id: "nodate", name: "日付なし", order: 2 }),
    ],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("GanttChart", () => {
  it("renders bars only for rows with dates", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("bar-late")).toBeInTheDocument();
    expect(screen.getByTestId("bar-future")).toBeInTheDocument();
    expect(screen.queryByTestId("bar-nodate")).toBeNull();
  });

  it("marks delayed bar with delayed class", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("bar-late").className).toContain("delayed");
    expect(screen.getByTestId("bar-future").className).not.toContain("delayed");
  });

  it("positions bar by day offset", () => {
    render(<GanttChart />);
    // chartStartはタスク最小日 = today-2 → futureバーのleftは7日分
    const bar = screen.getByTestId("bar-future");
    expect(bar.style.left).toBe(`${7 * DAY_W}px`);
    expect(bar.style.width).toBe(`${3 * DAY_W}px`);
  });

  it("renders today line", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("today-line")).toBeInTheDocument();
  });

  it("does not commit stale preview after pointercancel", () => {
    render(<GanttChart />);
    const bar = screen.getByTestId("bar-late");
    // ドラッグ開始→移動→キャンセル
    fireEvent.pointerDown(bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 100 + 24 * 3, pointerId: 1 });
    fireEvent.pointerCancel(bar, { pointerId: 1 });
    // その後の単純クリック(moveなし)
    fireEvent.pointerDown(bar, { clientX: 200, pointerId: 2 });
    fireEvent.pointerUp(bar, { pointerId: 2 });
    // 日付が変わっていないこと
    const t = useStore.getState().tasks.find((x) => x.id === "late")!;
    expect(t.startDate).toBe(addDays(today, -2));
    expect(t.endDate).toBe(addDays(today, 2));
  });
});
