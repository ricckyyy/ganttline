import { diffDays } from "./dates";

/** 予定上「今日までに進んでいるべき割合」より実際の進捗が低ければ遅れ。 */
export function isDelayed(
  start: string | null,
  end: string | null,
  progress: number,
  today: string
): boolean {
  if (!start || !end) return false;
  if (progress >= 100) return false;
  if (today < start) return false;
  const total = diffDays(start, end) + 1;
  const elapsed = Math.min(diffDays(start, today) + 1, total);
  return (elapsed / total) * 100 > progress;
}
