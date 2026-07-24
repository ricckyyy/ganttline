import { TaskGrid } from "./grid/TaskGrid";

export function GanttPage() {
  return (
    <div className="gantt-page">
      <div className="pane-grid" data-testid="pane-grid" style={{ width: 560, flex: "none" }}>
        <TaskGrid />
      </div>
      <div className="splitter" />
      <div className="pane-chart" data-testid="pane-chart" />
    </div>
  );
}
