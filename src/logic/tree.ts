import type { Task } from "../types";
import { diffDays } from "./dates";

export interface RowView {
  task: Task;
  depth: number;
  hasChildren: boolean;
  start: string | null;
  end: string | null;
  progress: number;
  duration: number | null;
}

export function childrenOf(tasks: Task[], parentId: string | null): Task[] {
  return tasks.filter((t) => t.parentId === parentId).sort((a, b) => a.order - b.order);
}

export function rollup(
  tasks: Task[],
  task: Task,
  visited: Set<string> = new Set()
): { start: string | null; end: string | null; progress: number } {
  if (visited.has(task.id)) {
    return { start: task.startDate, end: task.endDate, progress: task.progress };
  }
  visited.add(task.id);
  const kids = childrenOf(tasks, task.id);
  if (kids.length === 0) {
    return { start: task.startDate, end: task.endDate, progress: task.progress };
  }
  let start: string | null = null;
  let end: string | null = null;
  let weighted = 0;
  let totalDays = 0;
  for (const k of kids) {
    const a = rollup(tasks, k, visited);
    if (a.start && (!start || a.start < start)) start = a.start;
    if (a.end && (!end || a.end > end)) end = a.end;
    const d = a.start && a.end ? diffDays(a.start, a.end) + 1 : 1;
    weighted += a.progress * d;
    totalDays += d;
  }
  return { start, end, progress: totalDays ? Math.round(weighted / totalDays) : 0 };
}

export function visibleRows(tasks: Task[], respectCollapsed = true): RowView[] {
  const out: RowView[] = [];
  const visited = new Set<string>();
  const walk = (parentId: string | null, depth: number) => {
    for (const t of childrenOf(tasks, parentId)) {
      const kids = childrenOf(tasks, t.id);
      const agg = rollup(tasks, t);
      out.push({
        task: t,
        depth,
        hasChildren: kids.length > 0,
        start: agg.start,
        end: agg.end,
        progress: agg.progress,
        duration: agg.start && agg.end ? diffDays(agg.start, agg.end) + 1 : null,
      });
      if (!(respectCollapsed && t.collapsed) && !visited.has(t.id)) {
        visited.add(t.id);
        walk(t.id, depth + 1);
      }
    }
  };
  walk(null, 0);
  return out;
}

export function makeTask(projectId: string, parentId: string | null): Task {
  return {
    id: crypto.randomUUID(),
    projectId,
    parentId,
    order: 0,
    name: "",
    startDate: null,
    endDate: null,
    progress: 0,
    assignee: "",
    note: "",
    collapsed: false,
  };
}
