import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { StatusSettingsPanel } from "./StatusSettingsPanel";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: "2026-07-01", endDate: "2026-08-31", createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("StatusSettingsPanel", () => {
  it("shows default statuses when project has none configured", () => {
    render(<StatusSettingsPanel />);
    expect(screen.getByDisplayValue("未着手")).toBeInTheDocument();
    expect(screen.getByDisplayValue("実施中")).toBeInTheDocument();
    expect(screen.getByDisplayValue("完了")).toBeInTheDocument();
  });

  it("adds a row", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getByRole("button", { name: "+ 追加" }));
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
  });

  it("removes a row", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getAllByRole("button", { name: "削除" })[0]);
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
  });

  it("rejects duplicate thresholds on save", async () => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<StatusSettingsPanel />);
    const thresholdInputs = screen.getAllByRole("spinbutton");
    await userEvent.clear(thresholdInputs[1]);
    await userEvent.type(thresholdInputs[1], "0"); // 1行目(threshold=0)と重複させる
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(window.alert).toHaveBeenCalledWith("閾値が重複しています");
    expect(useStore.getState().projects[0].statuses).toBeUndefined();
  });

  it("rejects empty label on save", async () => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<StatusSettingsPanel />);
    const labelInputs = screen.getAllByRole("textbox");
    await userEvent.clear(labelInputs[0]);
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(window.alert).toHaveBeenCalledWith("名前を入力してください");
  });

  it("saves statuses sorted by threshold even when added out of order", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getByRole("button", { name: "+ 追加" }));
    const thresholdInputs = screen.getAllByRole("spinbutton");
    const labelInputs = screen.getAllByRole("textbox");
    const newIndex = thresholdInputs.length - 1;
    await userEvent.clear(thresholdInputs[newIndex]);
    await userEvent.type(thresholdInputs[newIndex], "50");
    await userEvent.type(labelInputs[newIndex], "新ステータス");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(useStore.getState().projects[0].statuses).toEqual([
        { threshold: 0, label: "未着手" },
        { threshold: 1, label: "実施中" },
        { threshold: 50, label: "新ステータス" },
        { threshold: 100, label: "完了" },
      ]);
    });
  });
});
