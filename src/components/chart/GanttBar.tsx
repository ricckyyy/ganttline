import { useRef, useState } from "react";
import type { RowView } from "../../logic/tree";
import { diffDays } from "../../logic/dates";
import { isDelayed } from "../../logic/delay";
import { applyBarDrag, type DragMode } from "../../logic/barDrag";
import { useStore } from "../../store/useStore";
import { DAY_W } from "./constants";

interface Props {
  row: RowView;
  chartStart: string;
  today: string;
}

export function GanttBar({ row, chartStart, today }: Props) {
  const updateTask = useStore((s) => s.updateTask);
  const [preview, setPreview] = useState<{ start: string; end: string } | null>(null);
  const dragState = useRef<{ mode: DragMode; originX: number } | null>(null);

  if (!row.start || !row.end) return null;
  const start = preview?.start ?? row.start;
  const end = preview?.end ?? row.end;
  const left = diffDays(chartStart, start) * DAY_W;
  const width = (diffDays(start, end) + 1) * DAY_W;
  const delayed = isDelayed(row.start, row.end, row.progress, today);
  const draggable = !row.hasChildren;

  const onPointerDown = (mode: DragMode) => (e: React.PointerEvent) => {
    if (!draggable) return;
    e.stopPropagation();
    setPreview(null);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragState.current = { mode, originX: e.clientX };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragState.current || !row.start || !row.end) return;
    const dayDelta = Math.round((e.clientX - dragState.current.originX) / DAY_W);
    setPreview(applyBarDrag(row.start, row.end, dragState.current.mode, dayDelta));
  };

  const onPointerCancel = () => {
    dragState.current = null;
    setPreview(null);
  };

  const onPointerUp = () => {
    if (dragState.current && preview) {
      updateTask(row.task.id, { startDate: preview.start, endDate: preview.end });
    }
    dragState.current = null;
    setPreview(null);
  };

  const cls = ["gantt-bar", delayed ? "delayed" : "", row.hasChildren ? "parent" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cls}
      data-testid={`bar-${row.task.id}`}
      style={{ left, width }}
      onPointerDown={onPointerDown("move")}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {row.progress > 0 && <div className="progress-fill" style={{ width: `${row.progress}%` }} />}
      {draggable && (
        <>
          <div className="handle left" onPointerDown={onPointerDown("resize-start")} />
          <div className="handle right" onPointerDown={onPointerDown("resize-end")} />
        </>
      )}
    </div>
  );
}
