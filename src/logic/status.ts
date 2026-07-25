import type { StatusRule } from "../types";

export const DEFAULT_STATUSES: StatusRule[] = [
  { threshold: 0, label: "未着手" },
  { threshold: 1, label: "実施中" },
  { threshold: 100, label: "完了" },
];

export function statusLabel(progress: number, statuses?: StatusRule[]): string {
  const rules = statuses && statuses.length > 0 ? statuses : DEFAULT_STATUSES;
  let best: StatusRule | null = null;
  for (const r of rules) {
    if (progress >= r.threshold && (!best || r.threshold > best.threshold)) {
      best = r;
    }
  }
  return best ? best.label : "";
}
