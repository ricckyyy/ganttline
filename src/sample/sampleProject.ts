import type { Project, Task } from "../types";
import { todayStr, addDays } from "../logic/dates";

export function createSampleData(): { project: Project; tasks: Task[] } {
  const today = todayStr();
  const now = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(),
    name: "サンプルプロジェクト",
    startDate: addDays(today, -7),
    endDate: addDays(today, 30),
    createdAt: now,
    updatedAt: now,
  };
  const pid = project.id;
  const base = (id: string, over: Partial<Task>): Task => ({
    id,
    projectId: pid,
    parentId: null,
    order: 0,
    name: "",
    startDate: null,
    endDate: null,
    progress: 0,
    assignee: "",
    note: "",
    collapsed: false,
    ...over,
  });
  const design = crypto.randomUUID();
  const dev = crypto.randomUUID();
  const tasks: Task[] = [
    base(design, { name: "設計", order: 0 }),
    base(crypto.randomUUID(), { name: "画面設計", parentId: design, order: 0, startDate: addDays(today, -7), endDate: addDays(today, -3), progress: 100, assignee: "山田" }),
    base(crypto.randomUUID(), { name: "DB設計", parentId: design, order: 1, startDate: addDays(today, -4), endDate: addDays(today, 1), progress: 30, assignee: "佐藤", note: "進捗が予定より低いので赤色=遅れ表示" }),
    base(dev, { name: "実装", order: 1 }),
    base(crypto.randomUUID(), { name: "グリッド実装", parentId: dev, order: 0, startDate: addDays(today, 2), endDate: addDays(today, 9), progress: 0, assignee: "山田" }),
    base(crypto.randomUUID(), { name: "チャート実装", parentId: dev, order: 1, startDate: addDays(today, 7), endDate: addDays(today, 14), progress: 0, assignee: "佐藤" }),
    base(crypto.randomUUID(), { name: "テスト", order: 2, startDate: addDays(today, 15), endDate: addDays(today, 21), progress: 0, note: "行を右クリックで挿入・削除・階層化できます" }),
  ];
  return { project, tasks };
}
