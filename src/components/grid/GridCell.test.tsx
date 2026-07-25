import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { DateCellEditor } from "./GridCell";

function setup(value = "2026-07-21") {
  const onCommit = vi.fn();
  const onCancel = vi.fn();
  const utils = render(<DateCellEditor value={value} onCommit={onCommit} onCancel={onCancel} />);
  const input = utils.container.querySelector('input[type="date"]') as HTMLInputElement;
  return { input, onCommit, onCancel };
}

describe("DateCellEditor", () => {
  it("renders a date input with the initial value", () => {
    const { input } = setup();
    expect(input).not.toBeNull();
    expect(input.value).toBe("2026-07-21");
  });

  it("commits immediately when a date is picked (change event)", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "2026-07-23" } });
    expect(onCommit).toHaveBeenCalledWith("2026-07-23", "none");
  });

  it("commits on Enter with move down", () => {
    const { input, onCommit } = setup();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "down");
  });

  it("commits on Tab with move right", () => {
    const { input, onCommit } = setup();
    fireEvent.keyDown(input, { key: "Tab" });
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "right");
  });

  it("cancels on Escape without committing", () => {
    const { input, onCommit, onCancel } = setup();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onCancel).toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("commits current value on blur", () => {
    const { input, onCommit } = setup();
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "none");
  });

  it("commits only once (change then blur)", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "2026-07-23" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});
