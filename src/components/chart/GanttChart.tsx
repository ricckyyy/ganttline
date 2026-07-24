import { useStore } from "../../store/useStore";
import { visibleRows } from "../../logic/tree";
import { eachDay, diffDays, isWeekend, todayStr } from "../../logic/dates";
import { DAY_W, ROW_H } from "./constants";
import { GanttBar } from "./GanttBar";

export function GanttChart() {
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const project = projects.find((p) => p.id === currentProjectId);
  if (!project) return null;

  const rows = visibleRows(tasks);
  // カレンダー範囲 = プロジェクト表示範囲 ∪ タスク日付範囲
  let chartStart = project.startDate;
  let chartEnd = project.endDate;
  for (const r of rows) {
    if (r.start && r.start < chartStart) chartStart = r.start;
    if (r.end && r.end > chartEnd) chartEnd = r.end;
  }

  const days = eachDay(chartStart, chartEnd);
  const today = todayStr();
  const totalW = days.length * DAY_W;

  // 月ヘッダー: 連続する同月をまとめる
  const months: { label: string; count: number }[] = [];
  for (const d of days) {
    const label = `${Number(d.slice(0, 4))}年${Number(d.slice(5, 7))}月`;
    const last = months[months.length - 1];
    if (last && last.label === label) last.count++;
    else months.push({ label, count: 1 });
  }

  const todayOffset = diffDays(chartStart, today);

  return (
    <div data-testid="gantt-chart" style={{ width: totalW }}>
      <div className="chart-header">
        <div className="chart-month-row">
          {months.map((m) => (
            <div key={m.label} className="chart-month-cell" style={{ width: m.count * DAY_W }}>
              {m.label}
            </div>
          ))}
        </div>
        <div className="chart-day-row">
          {days.map((d) => (
            <div key={d} className={`chart-day-cell${isWeekend(d) ? " weekend" : ""}`}>
              {Number(d.slice(8, 10))}
            </div>
          ))}
        </div>
      </div>
      <div className="chart-body" style={{ height: rows.length * ROW_H }}>
        {days.map(
          (d, i) =>
            isWeekend(d) && (
              <div key={d} className="weekend-stripe" style={{ left: i * DAY_W, width: DAY_W }} />
            )
        )}
        {todayOffset >= 0 && todayOffset < days.length && (
          <div
            className="today-line"
            data-testid="today-line"
            style={{ left: todayOffset * DAY_W + DAY_W / 2 }}
          />
        )}
        {rows.map((row) => (
          <div key={row.task.id} className="chart-row" style={{ height: ROW_H }}>
            <GanttBar row={row} chartStart={chartStart} today={today} />
          </div>
        ))}
      </div>
    </div>
  );
}
