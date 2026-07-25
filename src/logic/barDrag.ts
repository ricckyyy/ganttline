import { addDays } from "./dates";

export type DragMode = "move" | "resize-start" | "resize-end";

export function applyBarDrag(
  start: string,
  end: string,
  mode: DragMode,
  dayDelta: number
): { start: string; end: string } {
  if (mode === "move") return { start: addDays(start, dayDelta), end: addDays(end, dayDelta) };
  if (mode === "resize-start") {
    const ns = addDays(start, dayDelta);
    return { start: ns > end ? end : ns, end };
  }
  const ne = addDays(end, dayDelta);
  return { start, end: ne < start ? start : ne };
}
