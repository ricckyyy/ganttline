import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { AppHeader } from "./AppHeader";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  await useStore.getState().init();
});

describe("AppHeader", () => {
  it("shows current project in selector", () => {
    render(<AppHeader />);
    const select = screen.getByLabelText("プロジェクト選択") as HTMLSelectElement;
    expect(select.options[select.selectedIndex].text).toBe("サンプルプロジェクト");
  });

  it("creates a project via prompt", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("新案件A");
    render(<AppHeader />);
    await userEvent.click(screen.getByRole("button", { name: "+新規" }));
    await waitFor(() => {
      expect(useStore.getState().projects.some((p) => p.name === "新案件A")).toBe(true);
    });
  });

  it("switches project via selector", async () => {
    await useStore.getState().createProject("案件B");
    render(<AppHeader />);
    const select = screen.getByLabelText("プロジェクト選択");
    const first = useStore.getState().projects[0];
    await userEvent.selectOptions(select, first.id);
    expect(useStore.getState().currentProjectId).toBe(first.id);
  });

  it("opens the settings modal and shows the status category", async () => {
    render(<AppHeader />);
    await userEvent.click(screen.getByRole("button", { name: "設定" }));
    expect(screen.getByRole("heading", { name: "設定" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ステータス" })).toBeInTheDocument();
  });
});
