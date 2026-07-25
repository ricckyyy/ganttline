import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { SettingsModal } from "./SettingsModal";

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

describe("SettingsModal", () => {
  it("shows the status category selected by default with its panel", () => {
    render(<SettingsModal onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "ステータス" })).toHaveClass("active");
    expect(screen.getByDisplayValue("未着手")).toBeInTheDocument();
  });

  it("calls onClose when the close button is clicked", async () => {
    const onClose = vi.fn();
    render(<SettingsModal onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("calls onClose when clicking the overlay outside the modal", async () => {
    const onClose = vi.fn();
    const { container } = render(<SettingsModal onClose={onClose} />);
    await userEvent.click(container.querySelector(".modal-overlay")!);
    expect(onClose).toHaveBeenCalled();
  });

  it("does not close when clicking inside the modal body", async () => {
    const onClose = vi.fn();
    render(<SettingsModal onClose={onClose} />);
    await userEvent.click(screen.getByRole("heading", { name: "設定" }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
