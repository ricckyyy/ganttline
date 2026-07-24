import type { RowView } from "../../logic/tree";
import { diffDays } from "../../logic/dates";
import { isDelayed } from "../../logic/delay";
import { DAY_W } from "./constants";

interface Props {
  row: RowView;
  chartStart: string;
  today: string;
}

export function GanttBar({ row, chartStart, today }: Props) {
  if (!row.start || !row.end) return null;
  const left = diffDays(chartStart, row.start) * DAY_W;
  const width = (diffDays(row.start, row.end) + 1) * DAY_W;
  const delayed = isDelayed(row.start, row.end, row.progress, today);
  const cls = ["gantt-bar", delayed ? "delayed" : "", row.hasChildren ? "parent" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} data-testid={`bar-${row.task.id}`} style={{ left, width }}>
      {row.progress > 0 && (
        <div className="progress-fill" style={{ width: `${row.progress}%` }} />
      )}
    </div>
  );
}
