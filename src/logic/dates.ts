import { format, parse, isValid } from "date-fns";

export function toDate(s: string): Date {
  return new Date(s + "T00:00:00");
}

export function toStr(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function todayStr(): string {
  return toStr(new Date());
}

export function addDays(s: string, n: number): string {
  const d = toDate(s);
  d.setDate(d.getDate() + n);
  return toStr(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86400000);
}

export function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  for (let s = start; s <= end; s = addDays(s, 1)) out.push(s);
  return out;
}

export function isWeekend(s: string): boolean {
  const day = toDate(s).getDay();
  return day === 0 || day === 6;
}

/** 空文字は呼び出し側で先に処理する(クリア扱い)。不正入力はnull。 */
export function parseDateInput(input: string, baseYear: number): string | null {
  const t = input.trim();
  for (const fmt of ["yyyy-MM-dd", "yyyy/MM/dd"]) {
    const d = parse(t, fmt, new Date());
    if (isValid(d)) return toStr(d);
  }
  const m = t.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const d = new Date(baseYear, month - 1, day);
    if (d.getMonth() === month - 1 && d.getDate() === day) return toStr(d);
  }
  return null;
}
