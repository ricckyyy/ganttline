import { useRef, useState, useEffect } from "react";
import { TaskGrid } from "./grid/TaskGrid";
import { GanttChart } from "./chart/GanttChart";

export function GanttPage() {
  const [gridWidth, setGridWidth] = useState(560);
  const gridRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const syncing = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to || syncing.current) return;
    syncing.current = true;
    to.scrollTop = from.scrollTop;
    requestAnimationFrame(() => {
      syncing.current = false;
    });
  };

  useEffect(() => {
    return () => cleanupRef.current?.();
  }, []);

  const onSplitterDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = gridWidth;
    const onMove = (ev: PointerEvent) => {
      setGridWidth(Math.max(200, Math.min(900, startW + ev.clientX - startX)));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      cleanupRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    cleanupRef.current = onUp;
  };

  return (
    <div className="gantt-page">
      <div
        ref={gridRef}
        className="pane-grid"
        data-testid="pane-grid"
        style={{ width: gridWidth, flex: "none" }}
        onScroll={() => sync(gridRef.current, chartRef.current)}
      >
        <TaskGrid />
      </div>
      <div className="splitter" onPointerDown={onSplitterDown} />
      <div
        ref={chartRef}
        className="pane-chart"
        data-testid="pane-chart"
        onScroll={() => sync(chartRef.current, gridRef.current)}
      >
        <GanttChart />
      </div>
    </div>
  );
}
