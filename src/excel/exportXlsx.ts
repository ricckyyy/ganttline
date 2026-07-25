import ExcelJS from "exceljs";
import type { Project, Task } from "../types";
import { visibleRows } from "../logic/tree";
import { eachDay, isWeekend, todayStr } from "../logic/dates";
import { isDelayed } from "../logic/delay";
import { statusLabel } from "../logic/status";

const COLORS = {
  bar: "FFC9DAF8",
  barDone: "FF6D9EEB",
  late: "FFF4CCCC",
  lateDone: "FFE06666",
  weekend: "FFEFEFEF",
  header: "FFEEF1F5",
};

function fill(argb: string): ExcelJS.Fill {
  return { type: "pattern", pattern: "solid", fgColor: { argb } };
}

/** ExcelJSはUTC基準でシリアル値に変換するため、UTC 0時のDateにしてタイムゾーンによる日付ずれを防ぐ。 */
function excelDate(s: string): Date {
  return new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))));
}

export async function buildWorkbook(
  project: Project,
  tasks: Task[],
  today: string
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("ガントチャート");
  const rows = visibleRows(tasks, false);

  // カレンダー範囲 = プロジェクト表示範囲 ∪ タスク日付範囲
  let chartStart = project.startDate;
  let chartEnd = project.endDate;
  for (const r of rows) {
    if (r.start && r.start < chartStart) chartStart = r.start;
    if (r.end && r.end > chartEnd) chartEnd = r.end;
  }
  const days = eachDay(chartStart, chartEnd);
  const DATE_COL0 = 9; // I列

  // 行2: 列見出し
  const headers = ["No", "タスク名", "開始日", "終了日", "日数", "進捗%", "ステータス", "担当者"];
  headers.forEach((h, i) => {
    const c = ws.getCell(2, i + 1);
    c.value = h;
    c.fill = fill(COLORS.header);
  });

  // 行1: 月(連続同月をマージ) / 行2: 日
  let monthStart = 0;
  for (let i = 0; i <= days.length; i++) {
    const cur = i < days.length ? days[i].slice(0, 7) : "";
    if (i === days.length || (i > 0 && cur !== days[i - 1].slice(0, 7))) {
      const label = `${Number(days[monthStart].slice(0, 4))}年${Number(days[monthStart].slice(5, 7))}月`;
      const c1 = DATE_COL0 + monthStart;
      const c2 = DATE_COL0 + i - 1;
      if (c2 > c1) ws.mergeCells(1, c1, 1, c2);
      ws.getCell(1, c1).value = label;
      monthStart = i;
    }
  }
  days.forEach((d, i) => {
    const c = ws.getCell(2, DATE_COL0 + i);
    c.value = Number(d.slice(8, 10));
    c.fill = fill(isWeekend(d) ? COLORS.weekend : COLORS.header);
    if (d === today) {
      c.border = { left: { style: "medium", color: { argb: "FFE53935" } } };
    }
  });

  // 行3以降: タスク
  rows.forEach((row, ri) => {
    const r = ri + 3;
    ws.getCell(r, 1).value = ri + 1;
    ws.getCell(r, 2).value = "  ".repeat(row.depth) + row.task.name;
    const startCell = ws.getCell(r, 3);
    const endCell = ws.getCell(r, 4);
    if (row.start) {
      startCell.value = excelDate(row.start);
      startCell.numFmt = "yyyy/mm/dd";
    } else {
      startCell.value = "";
    }
    if (row.end) {
      endCell.value = excelDate(row.end);
      endCell.numFmt = "yyyy/mm/dd";
    } else {
      endCell.value = "";
    }
    ws.getCell(r, 5).value = row.duration ?? "";
    ws.getCell(r, 6).value = row.progress;
    ws.getCell(r, 7).value = statusLabel(row.progress, project.statuses);
    ws.getCell(r, 8).value = row.task.assignee;

    if (row.start && row.end) {
      const delayed = isDelayed(row.start, row.end, row.progress, today);
      const barDays = eachDay(row.start, row.end);
      const doneCount = Math.round((barDays.length * row.progress) / 100);
      barDays.forEach((d, di) => {
        const idx = days.indexOf(d);
        if (idx < 0) return;
        const done = di < doneCount;
        const argb = delayed
          ? done
            ? COLORS.lateDone
            : COLORS.late
          : done
            ? COLORS.barDone
            : COLORS.bar;
        ws.getCell(r, DATE_COL0 + idx).fill = fill(argb);
      });
    }
    // 土日背景(バーの塗りが優先)
    days.forEach((d, di) => {
      const cell = ws.getCell(r, DATE_COL0 + di);
      if (isWeekend(d) && !cell.fill) cell.fill = fill(COLORS.weekend);
    });
  });

  // 列幅・ウィンドウ枠固定
  ws.getColumn(1).width = 4;
  ws.getColumn(2).width = 28;
  ws.getColumn(3).width = 11;
  ws.getColumn(4).width = 11;
  ws.getColumn(5).width = 5;
  ws.getColumn(6).width = 7;
  ws.getColumn(7).width = 9;
  ws.getColumn(8).width = 10;
  for (let i = 0; i < days.length; i++) ws.getColumn(DATE_COL0 + i).width = 3.5;
  ws.views = [{ state: "frozen", xSplit: 8, ySplit: 2 }];

  return wb;
}

export async function exportXlsx(project: Project, tasks: Task[]): Promise<void> {
  const wb = await buildWorkbook(project, tasks, todayStr());
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${project.name}_ガントチャート_${todayStr().replaceAll("-", "")}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
