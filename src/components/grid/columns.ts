import type { Task, StatusRule } from "../../types";
import type { RowView } from "../../logic/tree";
import { parseDateInput } from "../../logic/dates";
import { statusLabel } from "../../logic/status";

export const COLUMNS = [
  { key: "name", label: "タスク名" },
  { key: "startDate", label: "開始日" },
  { key: "endDate", label: "終了日" },
  { key: "duration", label: "日数" },
  { key: "progress", label: "進捗%" },
  { key: "status", label: "ステータス" },
  { key: "assignee", label: "担当者" },
  { key: "note", label: "備考" },
] as const;

export type ColKey = (typeof COLUMNS)[number]["key"];

/** 親タスク行で編集不可の列。duration/statusは常に編集不可。 */
export function isReadonly(row: RowView, colKey: ColKey): boolean {
  if (colKey === "duration" || colKey === "status") return true;
  return row.hasChildren && (colKey === "startDate" || colKey === "endDate" || colKey === "progress");
}

export function cellText(row: RowView, colKey: ColKey, statuses?: StatusRule[]): string {
  switch (colKey) {
    case "name":
      return row.task.name;
    case "startDate":
      return row.start ?? "";
    case "endDate":
      return row.end ?? "";
    case "duration":
      return row.duration != null ? String(row.duration) : "";
    case "progress":
      return String(row.progress);
    case "status":
      return statusLabel(row.progress, statuses);
    case "assignee":
      return row.task.assignee;
    case "note":
      return row.task.note;
  }
}

export type CommitResult =
  | { patch: Partial<Task> }
  | { patch: Partial<Task>; warning: string }
  | { error: "invalid" };

export function commitCellEdit(
  row: RowView,
  colKey: string,
  text: string,
  baseYear: number
): CommitResult {
  switch (colKey) {
    case "name":
      return { patch: { name: text } };
    case "assignee":
      return { patch: { assignee: text } };
    case "note":
      return { patch: { note: text } };
    case "progress": {
      if (text.trim() === "") return { patch: { progress: 0 } };
      const n = Number(text.trim().replace("%", ""));
      if (!Number.isFinite(n)) return { error: "invalid" };
      return { patch: { progress: Math.max(0, Math.min(100, Math.round(n))) } };
    }
    case "startDate":
    case "endDate": {
      if (text.trim() === "") return { patch: { [colKey]: null } };
      const parsed = parseDateInput(text, baseYear);
      if (!parsed) return { error: "invalid" };
      const start = colKey === "startDate" ? parsed : row.task.startDate;
      const end = colKey === "endDate" ? parsed : row.task.endDate;
      if (start && end && start > end) {
        return { patch: { [colKey]: parsed }, warning: "開始日が終了日より後になっています" };
      }
      return { patch: { [colKey]: parsed } };
    }
    default:
      return { error: "invalid" };
  }
}
