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

function renumber(tasks: Task[], parentId: string | null): Task[] {
  const kids = childrenOf(tasks, parentId);
  return tasks.map((t) => {
    const i = kids.findIndex((k) => k.id === t.id);
    return i >= 0 && t.order !== i ? { ...t, order: i } : t;
  });
}

export function insertSibling(
  tasks: Task[],
  targetId: string,
  position: "above" | "below",
  newTask: Task
): Task[] {
  const target = tasks.find((t) => t.id === targetId);
  if (!target) return tasks;
  const inserted = {
    ...newTask,
    parentId: target.parentId,
    order: target.order + (position === "below" ? 0.5 : -0.5),
  };
  return renumber([...tasks, inserted], target.parentId);
}

export function deleteSubtree(tasks: Task[], id: string): Task[] {
  const target = tasks.find((t) => t.id === id);
  if (!target) return tasks;
  const doomed = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of tasks) {
      if (t.parentId && doomed.has(t.parentId) && !doomed.has(t.id)) {
        doomed.add(t.id);
        grew = true;
      }
    }
  }
  return renumber(tasks.filter((t) => !doomed.has(t.id)), target.parentId);
}

export function moveTask(
  tasks: Task[],
  id: string,
  targetId: string,
  position: "above" | "below"
): Task[] {
  if (id === targetId) return tasks;
  const target = tasks.find((t) => t.id === targetId);
  const source = tasks.find((t) => t.id === id);
  if (!target || !source) return tasks;
  // 自分の子孫の位置へは移動できない
  let p: Task | undefined = target;
  while (p) {
    if (p.id === id) return tasks;
    p = tasks.find((t) => t.id === p!.parentId);
  }
  const moved = tasks.map((t) =>
    t.id === id
      ? { ...t, parentId: target.parentId, order: target.order + (position === "below" ? 0.5 : -0.5) }
      : t
  );
  return renumber(renumber(moved, target.parentId), source.parentId);
}

export function indentTask(tasks: Task[], id: string): Task[] {
  const t = tasks.find((x) => x.id === id);
  if (!t) return tasks;
  const sibs = childrenOf(tasks, t.parentId);
  const i = sibs.findIndex((s) => s.id === id);
  if (i <= 0) return tasks;
  const newParent = sibs[i - 1];
  const next = tasks.map((x) =>
    x.id === id ? { ...x, parentId: newParent.id, order: childrenOf(tasks, newParent.id).length } : x
  );
  return renumber(next, t.parentId);
}

export function outdentTask(tasks: Task[], id: string): Task[] {
  const t = tasks.find((x) => x.id === id);
  if (!t || t.parentId === null) return tasks;
  const parent = tasks.find((x) => x.id === t.parentId)!;
  const next = tasks.map((x) =>
    x.id === id ? { ...x, parentId: parent.parentId, order: parent.order + 0.5 } : x
  );
  return renumber(renumber(next, parent.parentId), t.parentId);
}
