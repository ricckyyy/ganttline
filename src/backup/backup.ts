import type { Project, Task } from "../types";
import { exportAll, importAll } from "../db/repo";
import { todayStr } from "../logic/dates";

interface BackupData {
  projects: Project[];
  tasks: Task[];
}

export function serializeBackup(data: BackupData): string {
  return JSON.stringify({ app: "ganttline", version: 1, ...data }, null, 2);
}

export function parseBackup(json: string): BackupData {
  let obj: unknown;
  try {
    obj = JSON.parse(json);
  } catch {
    throw new Error("バックアップファイルの形式が不正です");
  }
  const o = obj as { app?: string; projects?: unknown; tasks?: unknown };
  if (o?.app !== "ganttline" || !Array.isArray(o.projects) || !Array.isArray(o.tasks)) {
    throw new Error("バックアップファイルの形式が不正です");
  }
  return { projects: o.projects as Project[], tasks: o.tasks as Task[] };
}

export async function downloadBackup(): Promise<void> {
  const json = serializeBackup(await exportAll());
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ganttline_backup_${todayStr().replaceAll("-", "")}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function restoreBackup(file: File): Promise<void> {
  const data = parseBackup(await file.text());
  await importAll(data);
}
