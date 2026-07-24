# Ganttline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Excel風グリッド入力とガントチャートが1画面で同期する、ブラウザ内保存(IndexedDB)のガントチャートWebアプリを作り、ガントチャート付き.xlsxを出力できるようにする。

**Architecture:** Vite + React + TypeScript のSPA。タスク配列はZustandストアに一元化し、左グリッドと右ガントが同じ配列を参照することで行同期を実現する。親集計・遅れ判定・行操作はDOM非依存の純粋関数(`src/logic/`)に隔離し、ここを重点的にユニットテストする。保存はDexie(IndexedDB)へのデバウンス自動保存。

**Tech Stack:** Vite, React, TypeScript, Zustand, Dexie, ExcelJS, date-fns, Vitest, Testing Library, fake-indexeddb(テスト用)

**Spec:** `docs/superpowers/specs/2026-07-24-ganttline-design.md`

## Global Constraints

- 日付は常に `"YYYY-MM-DD"` 形式の文字列で保持・受け渡しする(Date型をstate/DBに保存しない)
- UIテキストは日本語
- IndexedDBのDB名は `"ganttline"`、テーブルは `projects` / `tasks` の2つのみ
- 実行時依存は zustand / dexie / exceljs / date-fns のみ。グリッド・ガント描画ライブラリは追加しない
- IDは `crypto.randomUUID()` で生成
- テストは `vitest` 明示import方式(globals無効)。テストファイルは実装と同じディレクトリに `*.test.ts(x)`
- 進捗は0〜100の整数。progress=100は「完了」
- 全コミットの末尾に `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` を付ける
- 作業ディレクトリ: `/Users/rikit/Documents/GitHub/ganttline`

---

### Task 1: プロジェクトスキャフォールド

**Files:**
- Create: Viteテンプレート一式(`package.json`, `index.html`, `src/main.tsx`, `src/App.tsx` 他)
- Create: `vitest.config.ts`, `src/setupTests.ts`
- Test: `src/smoke.test.ts`

**Interfaces:**
- Consumes: なし
- Produces: `npm run dev` / `npm run build` / `npm test` が動く土台

- [ ] **Step 1: Viteテンプレートを展開**

```bash
cd /Users/rikit/Documents/GitHub/ganttline
npm create vite@latest .scaffold -- --template react-ts
cp -R .scaffold/. .
rm -rf .scaffold
npm install
npm install zustand dexie exceljs date-fns
npm install -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom fake-indexeddb
```

- [ ] **Step 2: vitest設定を作成**

`vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["src/setupTests.ts"],
  },
});
```

`src/setupTests.ts`:

```ts
import "@testing-library/jest-dom/vitest";
```

`package.json` の scripts に追加: `"test": "vitest run"`

- [ ] **Step 3: スモークテストを書く**

`src/smoke.test.ts`:

```ts
import { describe, it, expect } from "vitest";

describe("smoke", () => {
  it("test runner works", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 4: 動作確認**

Run: `npm test` → Expected: PASS (1 test)
Run: `npm run build` → Expected: エラーなく `dist/` 生成

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "chore: Vite+React+TS scaffold with vitest"
```

---

### Task 2: 型定義と日付ユーティリティ

**Files:**
- Create: `src/types.ts`, `src/logic/dates.ts`
- Test: `src/logic/dates.test.ts`

**Interfaces:**
- Consumes: なし
- Produces:
  - `types.ts`: `interface Project { id; name; startDate; endDate; createdAt; updatedAt: string }`, `interface Task { id; projectId: string; parentId: string | null; order: number; name: string; startDate: string | null; endDate: string | null; progress: number; assignee: string; note: string; collapsed: boolean }`
  - `dates.ts`: `toDate(s: string): Date`, `toStr(d: Date): string`, `todayStr(): string`, `addDays(s: string, n: number): string`, `diffDays(a: string, b: string): number`(b−a日数), `eachDay(start: string, end: string): string[]`, `isWeekend(s: string): boolean`, `parseDateInput(input: string, baseYear: number): string | null`(不正入力はnull)

- [ ] **Step 1: 失敗するテストを書く**

`src/logic/dates.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { addDays, diffDays, eachDay, isWeekend, parseDateInput } from "./dates";

describe("dates", () => {
  it("addDays crosses month boundary", () => {
    expect(addDays("2026-07-31", 1)).toBe("2026-08-01");
    expect(addDays("2026-08-01", -1)).toBe("2026-07-31");
  });
  it("diffDays returns b minus a in days", () => {
    expect(diffDays("2026-07-21", "2026-07-25")).toBe(4);
    expect(diffDays("2026-07-25", "2026-07-21")).toBe(-4);
  });
  it("eachDay is inclusive", () => {
    expect(eachDay("2026-07-30", "2026-08-01")).toEqual(["2026-07-30", "2026-07-31", "2026-08-01"]);
  });
  it("isWeekend detects Sat/Sun", () => {
    expect(isWeekend("2026-07-25")).toBe(true); // Sat
    expect(isWeekend("2026-07-26")).toBe(true); // Sun
    expect(isWeekend("2026-07-24")).toBe(false); // Fri
  });
  it("parseDateInput accepts ISO, slash, short form", () => {
    expect(parseDateInput("2026-07-23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("2026/07/23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("7/23", 2026)).toBe("2026-07-23");
    expect(parseDateInput("07-23", 2026)).toBe("2026-07-23");
  });
  it("parseDateInput rejects invalid input", () => {
    expect(parseDateInput("abc", 2026)).toBeNull();
    expect(parseDateInput("13/45", 2026)).toBeNull();
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- dates`
Expected: FAIL(`./dates` が存在しない)

- [ ] **Step 3: 実装**

`src/types.ts`:

```ts
export interface Project {
  id: string;
  name: string;
  startDate: string; // カレンダー表示開始日 "YYYY-MM-DD"
  endDate: string;   // カレンダー表示終了日
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  parentId: string | null;
  order: number; // 同一親内の表示順
  name: string;
  startDate: string | null;
  endDate: string | null;
  progress: number; // 0-100
  assignee: string;
  note: string;
  collapsed: boolean;
}
```

`src/logic/dates.ts`:

```ts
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
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- dates`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/types.ts src/logic/dates.ts src/logic/dates.test.ts
git commit -m "feat: 型定義と日付ユーティリティ"
```

---

### Task 3: タスクツリー(階層・親集計・表示行)

**Files:**
- Create: `src/logic/tree.ts`
- Test: `src/logic/tree.test.ts`

**Interfaces:**
- Consumes: `Task`(types.ts), `diffDays`(dates.ts)
- Produces:
  - `interface RowView { task: Task; depth: number; hasChildren: boolean; start: string | null; end: string | null; progress: number; duration: number | null }`
  - `childrenOf(tasks: Task[], parentId: string | null): Task[]`(order順)
  - `rollup(tasks: Task[], task: Task): { start: string | null; end: string | null; progress: number }`(親は子から集計)
  - `visibleRows(tasks: Task[], respectCollapsed?: boolean): RowView[]`(DFS順。respectCollapsed=trueで折りたたみ配下を除外。省略時true)
  - `makeTask(projectId: string, parentId: string | null): Task`(空タスク生成)

- [ ] **Step 1: 失敗するテストを書く**

`src/logic/tree.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { Task } from "../types";
import { visibleRows, rollup, makeTask } from "./tree";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

describe("tree", () => {
  const tasks: Task[] = [
    T({ id: "a", name: "設計", order: 0 }),
    T({ id: "a1", name: "画面設計", parentId: "a", order: 0, startDate: "2026-07-21", endDate: "2026-07-23", progress: 80 }),
    T({ id: "a2", name: "DB設計", parentId: "a", order: 1, startDate: "2026-07-23", endDate: "2026-07-25", progress: 0 }),
    T({ id: "b", name: "実装", order: 1, startDate: "2026-07-26", endDate: "2026-07-28", progress: 0 }),
  ];

  it("visibleRows returns DFS order with depth", () => {
    const rows = visibleRows(tasks);
    expect(rows.map((r) => r.task.id)).toEqual(["a", "a1", "a2", "b"]);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 1, 0]);
    expect(rows[0].hasChildren).toBe(true);
    expect(rows[3].hasChildren).toBe(false);
  });

  it("parent rolls up min start / max end / duration-weighted progress", () => {
    const agg = rollup(tasks, tasks[0]);
    expect(agg.start).toBe("2026-07-21");
    expect(agg.end).toBe("2026-07-25");
    // (80*3 + 0*3) / 6 = 40
    expect(agg.progress).toBe(40);
  });

  it("collapsed parent hides children when respectCollapsed", () => {
    const t2 = tasks.map((t) => (t.id === "a" ? { ...t, collapsed: true } : t));
    expect(visibleRows(t2).map((r) => r.task.id)).toEqual(["a", "b"]);
    expect(visibleRows(t2, false).map((r) => r.task.id)).toEqual(["a", "a1", "a2", "b"]);
  });

  it("duration is inclusive day count, null when dates missing", () => {
    const rows = visibleRows(tasks);
    expect(rows[1].duration).toBe(3);
    expect(visibleRows([T({ id: "x" })])[0].duration).toBeNull();
  });

  it("makeTask creates blank task", () => {
    const t = makeTask("p1", null);
    expect(t.projectId).toBe("p1");
    expect(t.startDate).toBeNull();
    expect(t.progress).toBe(0);
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- tree`
Expected: FAIL(`./tree` が存在しない)

- [ ] **Step 3: 実装**

`src/logic/tree.ts`:

```ts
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
  task: Task
): { start: string | null; end: string | null; progress: number } {
  const kids = childrenOf(tasks, task.id);
  if (kids.length === 0) {
    return { start: task.startDate, end: task.endDate, progress: task.progress };
  }
  let start: string | null = null;
  let end: string | null = null;
  let weighted = 0;
  let totalDays = 0;
  for (const k of kids) {
    const a = rollup(tasks, k);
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
      if (!(respectCollapsed && t.collapsed)) walk(t.id, depth + 1);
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
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- tree`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/logic/tree.ts src/logic/tree.test.ts
git commit -m "feat: タスクツリーの親集計と表示行計算"
```

---

### Task 4: 行操作(挿入・削除・移動・階層化)

**Files:**
- Modify: `src/logic/tree.ts`(末尾に追加)
- Test: `src/logic/treeOps.test.ts`

**Interfaces:**
- Consumes: `Task`, `childrenOf`, `makeTask`
- Produces(すべて純粋関数、新しい配列を返す):
  - `insertSibling(tasks: Task[], targetId: string, position: "above" | "below", newTask: Task): Task[]`
  - `deleteSubtree(tasks: Task[], id: string): Task[]`(子孫ごと削除)
  - `moveTask(tasks: Task[], id: string, targetId: string, position: "above" | "below"): Task[]`(自分の子孫への移動は無視)
  - `indentTask(tasks: Task[], id: string): Task[]`(直前の兄弟の子にする。先頭行は無変化)
  - `outdentTask(tasks: Task[], id: string): Task[]`(親の直後の兄弟にする。ルートは無変化)

- [ ] **Step 1: 失敗するテストを書く**

`src/logic/treeOps.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { Task } from "../types";
import {
  insertSibling,
  deleteSubtree,
  moveTask,
  indentTask,
  outdentTask,
  makeTask,
  visibleRows,
} from "./tree";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

const base = (): Task[] => [
  T({ id: "a", order: 0 }),
  T({ id: "a1", parentId: "a", order: 0 }),
  T({ id: "a2", parentId: "a", order: 1 }),
  T({ id: "b", order: 1 }),
];

const ids = (tasks: Task[]) => visibleRows(tasks).map((r) => r.task.id);

describe("tree operations", () => {
  it("insertSibling above/below", () => {
    const nt = { ...makeTask("p1", null), id: "new" };
    expect(ids(insertSibling(base(), "a2", "below", nt))).toEqual(["a", "a1", "a2", "new", "b"]);
    expect(ids(insertSibling(base(), "a", "above", { ...nt }))).toEqual(["new", "a", "a1", "a2", "b"]);
  });

  it("inserted sibling inherits target's parent", () => {
    const nt = { ...makeTask("p1", null), id: "new" };
    const next = insertSibling(base(), "a1", "below", nt);
    expect(next.find((t) => t.id === "new")!.parentId).toBe("a");
  });

  it("deleteSubtree removes descendants", () => {
    expect(ids(deleteSubtree(base(), "a"))).toEqual(["b"]);
    expect(ids(deleteSubtree(base(), "a1"))).toEqual(["a", "a2", "b"]);
  });

  it("moveTask reorders across parents", () => {
    expect(ids(moveTask(base(), "b", "a1", "above"))).toEqual(["a", "b", "a1", "a2"]);
    expect(moveTask(base(), "b", "a1", "above").find((t) => t.id === "b")!.parentId).toBe("a");
  });

  it("moveTask into own subtree is a no-op", () => {
    expect(ids(moveTask(base(), "a", "a1", "below"))).toEqual(["a", "a1", "a2", "b"]);
  });

  it("indentTask makes task child of previous sibling", () => {
    const next = indentTask(base(), "b");
    expect(next.find((t) => t.id === "b")!.parentId).toBe("a");
    expect(ids(next)).toEqual(["a", "a1", "a2", "b"]);
    // 先頭行(前の兄弟なし)は無変化
    expect(indentTask(base(), "a")).toEqual(base());
  });

  it("outdentTask moves task after its parent", () => {
    const next = outdentTask(base(), "a1");
    expect(next.find((t) => t.id === "a1")!.parentId).toBeNull();
    expect(ids(next)).toEqual(["a", "a2", "a1", "b"]);
    expect(outdentTask(base(), "b")).toEqual(base());
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- treeOps`
Expected: FAIL(`insertSibling` 未定義)

- [ ] **Step 3: 実装(tree.ts末尾に追加)**

```ts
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
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- treeOps`
Expected: PASS (7 tests)。`npm test` で全テストPASSも確認。

- [ ] **Step 5: Commit**

```bash
git add src/logic/tree.ts src/logic/treeOps.test.ts
git commit -m "feat: 行の挿入・削除・移動・階層化"
```

---

### Task 5: 遅れ判定

**Files:**
- Create: `src/logic/delay.ts`
- Test: `src/logic/delay.test.ts`

**Interfaces:**
- Consumes: `diffDays`(dates.ts)
- Produces: `isDelayed(start: string | null, end: string | null, progress: number, today: string): boolean`

- [ ] **Step 1: 失敗するテストを書く**

`src/logic/delay.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { isDelayed } from "./delay";

describe("isDelayed", () => {
  // 期間: 7/21〜7/25 (5日間)
  it("not delayed before start", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 0, "2026-07-20")).toBe(false);
  });
  it("delayed when progress behind expected", () => {
    // 7/23時点: 経過3日/5日 = あるべき60% > 実際40% → 遅れ
    expect(isDelayed("2026-07-21", "2026-07-25", 40, "2026-07-23")).toBe(true);
  });
  it("not delayed when on track", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 60, "2026-07-23")).toBe(false);
    expect(isDelayed("2026-07-21", "2026-07-25", 80, "2026-07-23")).toBe(false);
  });
  it("completed task is never delayed", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 100, "2026-08-01")).toBe(false);
  });
  it("past-due incomplete task is delayed", () => {
    expect(isDelayed("2026-07-21", "2026-07-25", 90, "2026-08-01")).toBe(true);
  });
  it("missing dates are never delayed", () => {
    expect(isDelayed(null, "2026-07-25", 0, "2026-07-23")).toBe(false);
    expect(isDelayed("2026-07-21", null, 0, "2026-07-23")).toBe(false);
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- delay`
Expected: FAIL(`./delay` が存在しない)

- [ ] **Step 3: 実装**

`src/logic/delay.ts`:

```ts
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
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- delay`
Expected: PASS (6 tests)

- [ ] **Step 5: Commit**

```bash
git add src/logic/delay.ts src/logic/delay.test.ts
git commit -m "feat: 進捗ベースの遅れ判定"
```

---

### Task 6: バードラッグ計算

**Files:**
- Create: `src/logic/barDrag.ts`
- Test: `src/logic/barDrag.test.ts`

**Interfaces:**
- Consumes: `addDays`(dates.ts)
- Produces: `type DragMode = "move" | "resize-start" | "resize-end"`, `applyBarDrag(start: string, end: string, mode: DragMode, dayDelta: number): { start: string; end: string }`

- [ ] **Step 1: 失敗するテストを書く**

`src/logic/barDrag.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { applyBarDrag } from "./barDrag";

describe("applyBarDrag", () => {
  it("move shifts both dates", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "move", 3)).toEqual({
      start: "2026-07-24",
      end: "2026-07-28",
    });
    expect(applyBarDrag("2026-07-21", "2026-07-25", "move", -2)).toEqual({
      start: "2026-07-19",
      end: "2026-07-23",
    });
  });
  it("resize-start changes start only, clamped to end", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-start", 2).start).toBe("2026-07-23");
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-start", 10).start).toBe("2026-07-25");
  });
  it("resize-end changes end only, clamped to start", () => {
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-end", -2).end).toBe("2026-07-23");
    expect(applyBarDrag("2026-07-21", "2026-07-25", "resize-end", -10).end).toBe("2026-07-21");
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- barDrag` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/logic/barDrag.ts`:

```ts
import { addDays } from "./dates";

export type DragMode = "move" | "resize-start" | "resize-end";

export function applyBarDrag(
  start: string,
  end: string,
  mode: DragMode,
  dayDelta: number
): { start: string; end: string } {
  if (mode === "move") return { start: addDays(start, dayDelta), end: addDays(end, dayDelta) };
  if (mode === "resize-start") {
    const ns = addDays(start, dayDelta);
    return { start: ns > end ? end : ns, end };
  }
  const ne = addDays(end, dayDelta);
  return { start, end: ne < start ? start : ne };
}
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- barDrag` → Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/logic/barDrag.ts src/logic/barDrag.test.ts
git commit -m "feat: バードラッグの日付計算"
```

---

### Task 7: IndexedDB永続化(Dexie)

**Files:**
- Create: `src/db/db.ts`, `src/db/repo.ts`
- Test: `src/db/repo.test.ts`

**Interfaces:**
- Consumes: `Project`, `Task`
- Produces:
  - `db.ts`: `export const db: GanttDB`(DB名 `"ganttline"`、`projects: "id"`, `tasks: "id, projectId"`)
  - `repo.ts`: `loadProjects(): Promise<Project[]>`(createdAt昇順), `loadTasks(projectId: string): Promise<Task[]>`, `saveProject(p: Project): Promise<void>`, `deleteProject(id: string): Promise<void>`(タスクごと削除), `saveTasks(projectId: string, tasks: Task[]): Promise<void>`(差分削除+bulkPut), `exportAll(): Promise<{ projects: Project[]; tasks: Task[] }>`, `importAll(data: { projects: Project[]; tasks: Task[] }): Promise<void>`(全消し+投入)

- [ ] **Step 1: 失敗するテストを書く**

`src/db/repo.test.ts`(先頭の `fake-indexeddb/auto` importが必須):

```ts
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { db } from "./db";
import {
  loadProjects,
  loadTasks,
  saveProject,
  deleteProject,
  saveTasks,
  exportAll,
  importAll,
} from "./repo";
import type { Project, Task } from "../types";

const P = (id: string, createdAt: string): Project => ({
  id,
  name: "P" + id,
  startDate: "2026-07-01",
  endDate: "2026-08-31",
  createdAt,
  updatedAt: createdAt,
});

const T = (id: string, projectId: string): Task => ({
  id,
  projectId,
  parentId: null,
  order: 0,
  name: "t" + id,
  startDate: null,
  endDate: null,
  progress: 0,
  assignee: "",
  note: "",
  collapsed: false,
});

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
});

describe("repo", () => {
  it("saves and loads projects in createdAt order", async () => {
    await saveProject(P("b", "2026-07-02T00:00:00Z"));
    await saveProject(P("a", "2026-07-01T00:00:00Z"));
    const list = await loadProjects();
    expect(list.map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("saveTasks deletes removed rows and upserts the rest", async () => {
    await saveTasks("p1", [T("1", "p1"), T("2", "p1")]);
    await saveTasks("p1", [{ ...T("1", "p1"), name: "renamed" }]);
    const tasks = await loadTasks("p1");
    expect(tasks).toHaveLength(1);
    expect(tasks[0].name).toBe("renamed");
  });

  it("saveTasks does not touch other projects", async () => {
    await saveTasks("p1", [T("1", "p1")]);
    await saveTasks("p2", [T("2", "p2")]);
    expect(await loadTasks("p1")).toHaveLength(1);
  });

  it("deleteProject removes project and its tasks", async () => {
    await saveProject(P("p1", "2026-07-01T00:00:00Z"));
    await saveTasks("p1", [T("1", "p1")]);
    await deleteProject("p1");
    expect(await loadProjects()).toHaveLength(0);
    expect(await loadTasks("p1")).toHaveLength(0);
  });

  it("export/import round-trips", async () => {
    await saveProject(P("p1", "2026-07-01T00:00:00Z"));
    await saveTasks("p1", [T("1", "p1")]);
    const dump = await exportAll();
    await db.projects.clear();
    await db.tasks.clear();
    await importAll(dump);
    expect(await loadProjects()).toHaveLength(1);
    expect(await loadTasks("p1")).toHaveLength(1);
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- repo` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/db/db.ts`:

```ts
import Dexie, { type Table } from "dexie";
import type { Project, Task } from "../types";

export class GanttDB extends Dexie {
  projects!: Table<Project, string>;
  tasks!: Table<Task, string>;

  constructor() {
    super("ganttline");
    this.version(1).stores({
      projects: "id",
      tasks: "id, projectId",
    });
  }
}

export const db = new GanttDB();
```

`src/db/repo.ts`:

```ts
import { db } from "./db";
import type { Project, Task } from "../types";

export async function loadProjects(): Promise<Project[]> {
  const all = await db.projects.toArray();
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function loadTasks(projectId: string): Promise<Task[]> {
  return db.tasks.where("projectId").equals(projectId).toArray();
}

export async function saveProject(p: Project): Promise<void> {
  await db.projects.put(p);
}

export async function deleteProject(id: string): Promise<void> {
  await db.transaction("rw", db.projects, db.tasks, async () => {
    await db.projects.delete(id);
    await db.tasks.where("projectId").equals(id).delete();
  });
}

export async function saveTasks(projectId: string, tasks: Task[]): Promise<void> {
  await db.transaction("rw", db.tasks, async () => {
    const existing = (await db.tasks.where("projectId").equals(projectId).primaryKeys()) as string[];
    const keep = new Set(tasks.map((t) => t.id));
    await db.tasks.bulkDelete(existing.filter((k) => !keep.has(k)));
    await db.tasks.bulkPut(tasks);
  });
}

export async function exportAll(): Promise<{ projects: Project[]; tasks: Task[] }> {
  return { projects: await db.projects.toArray(), tasks: await db.tasks.toArray() };
}

export async function importAll(data: { projects: Project[]; tasks: Task[] }): Promise<void> {
  await db.transaction("rw", db.projects, db.tasks, async () => {
    await db.projects.clear();
    await db.tasks.clear();
    await db.projects.bulkPut(data.projects);
    await db.tasks.bulkPut(data.tasks);
  });
}
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- repo` → Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/db/db.ts src/db/repo.ts src/db/repo.test.ts
git commit -m "feat: Dexieによる永続化レイヤー"
```

---

### Task 8: Zustandストア(状態一元化・Undo/Redo・自動保存)

**Files:**
- Create: `src/store/useStore.ts`
- Test: `src/store/useStore.test.ts`

**Interfaces:**
- Consumes: repo全関数, `makeTask`, `Project`, `Task`
- Produces: `useStore`(Zustand hook)。stateとaction:
  - state: `projects: Project[]`, `currentProjectId: string | null`, `tasks: Task[]`, `selection: { row: number; col: number } | null`, `editing: { initialText?: string } | null`, `saveError: boolean`, `undoStack: Task[][]`, `redoStack: Task[][]`
  - actions: `init(): Promise<void>`, `createProject(name: string): Promise<void>`, `switchProject(id: string): Promise<void>`, `removeProject(id: string): Promise<void>`, `applyTasks(next: Task[]): void`(Undo履歴push+デバウンス保存), `updateTask(id: string, patch: Partial<Task>): void`, `undo(): void`, `redo(): void`, `setSelection(cell: { row: number; col: number } | null): void`, `startEditing(initialText?: string): void`, `stopEditing(): void`, `reloadFromDb(): Promise<void>`
  - 定数: `export const SAVE_DEBOUNCE_MS = 300`

- [ ] **Step 1: 失敗するテストを書く**

`src/store/useStore.test.ts`:

```ts
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { db } from "../db/db";
import { useStore, SAVE_DEBOUNCE_MS } from "./useStore";
import { makeTask } from "../logic/tree";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  useStore.setState({
    projects: [],
    currentProjectId: null,
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("useStore", () => {
  it("init creates a default project when db is empty", async () => {
    await useStore.getState().init();
    const s = useStore.getState();
    expect(s.projects).toHaveLength(1);
    expect(s.currentProjectId).toBe(s.projects[0].id);
    expect(s.tasks.length).toBeGreaterThan(0);
  });

  it("applyTasks pushes undo history and undo/redo restores", async () => {
    await useStore.getState().init();
    const before = useStore.getState().tasks;
    const t = makeTask(useStore.getState().currentProjectId!, null);
    useStore.getState().applyTasks([...before, { ...t, name: "added" }]);
    expect(useStore.getState().tasks).toHaveLength(before.length + 1);

    useStore.getState().undo();
    expect(useStore.getState().tasks).toHaveLength(before.length);

    useStore.getState().redo();
    expect(useStore.getState().tasks).toHaveLength(before.length + 1);
  });

  it("updateTask patches one task", async () => {
    await useStore.getState().init();
    const id = useStore.getState().tasks[0].id;
    useStore.getState().updateTask(id, { name: "renamed", progress: 50 });
    const t = useStore.getState().tasks.find((x) => x.id === id)!;
    expect(t.name).toBe("renamed");
    expect(t.progress).toBe(50);
  });

  it("applyTasks persists to db after debounce", async () => {
    // 注意: init()はIndexedDB(fake-indexeddb)を使うため、fake timers有効化より前に済ませる
    await useStore.getState().init();
    vi.useFakeTimers();
    const pid = useStore.getState().currentProjectId!;
    const t = { ...makeTask(pid, null), name: "persisted" };
    useStore.getState().applyTasks([...useStore.getState().tasks, t]);
    await vi.advanceTimersByTimeAsync(SAVE_DEBOUNCE_MS + 50);
    vi.useRealTimers();
    const saved = await db.tasks.where("projectId").equals(pid).toArray();
    expect(saved.some((x) => x.name === "persisted")).toBe(true);
  });

  it("createProject switches to the new project", async () => {
    await useStore.getState().init();
    await useStore.getState().createProject("新案件");
    const s = useStore.getState();
    expect(s.projects).toHaveLength(2);
    expect(s.projects.find((p) => p.id === s.currentProjectId)!.name).toBe("新案件");
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- useStore` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/store/useStore.ts`:

```ts
import { create } from "zustand";
import type { Project, Task } from "../types";
import * as repo from "../db/repo";
import { makeTask } from "../logic/tree";
import { todayStr, addDays } from "../logic/dates";

export const SAVE_DEBOUNCE_MS = 300;
const UNDO_LIMIT = 100;

export interface Cell {
  row: number;
  col: number;
}

interface GanttState {
  projects: Project[];
  currentProjectId: string | null;
  tasks: Task[];
  selection: Cell | null;
  editing: { initialText?: string } | null;
  saveError: boolean;
  undoStack: Task[][];
  redoStack: Task[][];
  init(): Promise<void>;
  createProject(name: string): Promise<void>;
  switchProject(id: string): Promise<void>;
  removeProject(id: string): Promise<void>;
  applyTasks(next: Task[]): void;
  updateTask(id: string, patch: Partial<Task>): void;
  undo(): void;
  redo(): void;
  setSelection(cell: Cell | null): void;
  startEditing(initialText?: string): void;
  stopEditing(): void;
  reloadFromDb(): Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

function newProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name,
    startDate: todayStr(),
    endDate: addDays(todayStr(), 59),
    createdAt: now,
    updatedAt: now,
  };
}

export const useStore = create<GanttState>((set, get) => {
  function persist(projectId: string, tasks: Task[]) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      repo.saveTasks(projectId, tasks).then(
        () => set({ saveError: false }),
        () => set({ saveError: true })
      );
    }, SAVE_DEBOUNCE_MS);
  }

  return {
    projects: [],
    currentProjectId: null,
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],

    async init() {
      let projects = await repo.loadProjects();
      if (projects.length === 0) {
        const p = newProject("マイプロジェクト");
        await repo.saveProject(p);
        await repo.saveTasks(p.id, [makeTask(p.id, null)]);
        projects = [p];
      }
      const current = projects[0];
      let tasks = await repo.loadTasks(current.id);
      if (tasks.length === 0) tasks = [makeTask(current.id, null)];
      set({ projects, currentProjectId: current.id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 } });
    },

    async createProject(name: string) {
      const p = newProject(name);
      await repo.saveProject(p);
      const tasks = [makeTask(p.id, null)];
      await repo.saveTasks(p.id, tasks);
      set({ projects: [...get().projects, p], currentProjectId: p.id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 } });
    },

    async switchProject(id: string) {
      let tasks = await repo.loadTasks(id);
      if (tasks.length === 0) tasks = [makeTask(id, null)];
      set({ currentProjectId: id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 }, editing: null });
    },

    async removeProject(id: string) {
      await repo.deleteProject(id);
      const projects = get().projects.filter((p) => p.id !== id);
      if (projects.length === 0) {
        set({ projects: [] });
        await get().init();
        return;
      }
      set({ projects });
      if (get().currentProjectId === id) await get().switchProject(projects[0].id);
    },

    applyTasks(next: Task[]) {
      const { tasks, undoStack, currentProjectId } = get();
      if (!currentProjectId) return;
      const ensured = next.length === 0 ? [makeTask(currentProjectId, null)] : next;
      set({
        tasks: ensured,
        undoStack: [...undoStack.slice(-UNDO_LIMIT + 1), tasks],
        redoStack: [],
      });
      persist(currentProjectId, ensured);
    },

    updateTask(id: string, patch: Partial<Task>) {
      get().applyTasks(get().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },

    undo() {
      const { undoStack, redoStack, tasks, currentProjectId } = get();
      const prev = undoStack[undoStack.length - 1];
      if (!prev || !currentProjectId) return;
      set({ tasks: prev, undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, tasks] });
      persist(currentProjectId, prev);
    },

    redo() {
      const { undoStack, redoStack, tasks, currentProjectId } = get();
      const next = redoStack[redoStack.length - 1];
      if (!next || !currentProjectId) return;
      set({ tasks: next, redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, tasks] });
      persist(currentProjectId, next);
    },

    setSelection(cell) {
      set({ selection: cell });
    },
    startEditing(initialText) {
      set({ editing: { initialText } });
    },
    stopEditing() {
      set({ editing: null });
    },

    async reloadFromDb() {
      const projects = await repo.loadProjects();
      set({ projects, currentProjectId: null, tasks: [] });
      if (projects.length > 0) await get().switchProject(projects[0].id);
      else await get().init();
    },
  };
});
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- useStore` → Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add src/store/useStore.ts src/store/useStore.test.ts
git commit -m "feat: Zustandストア(Undo/Redo・デバウンス自動保存)"
```

---

### Task 9: アプリ骨格(App / AppHeader / GanttPage / スタイル)

**Files:**
- Modify: `src/App.tsx`, `src/main.tsx`
- Create: `src/components/AppHeader.tsx`, `src/components/GanttPage.tsx`, `src/styles.css`
- Delete: `src/App.css`, `src/index.css`(テンプレートの既定CSS。main.tsxのimportも差し替え)
- Test: `src/components/AppHeader.test.tsx`

**Interfaces:**
- Consumes: `useStore`
- Produces:
  - `App`: 起動時に `init()` を呼び、`AppHeader` + `GanttPage` を表示
  - `AppHeader`: プロジェクト `<select>`(`aria-label="プロジェクト選択"`)、`+新規` `削除` `Excel出力` `バックアップ` `復元` ボタン。Excel/バックアップ機能は後続Taskで配線するため、この時点では `onExportExcel?: () => void` 等のpropsではなく **ボタンだけ置いてdisabled** にする
  - `GanttPage`: この時点では左右2ペインの空枠(グリッドとチャートはTask 10/12で挿入)

- [ ] **Step 1: 失敗するテストを書く**

`src/components/AppHeader.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { AppHeader } from "./AppHeader";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  await useStore.getState().init();
});

describe("AppHeader", () => {
  it("shows current project in selector", () => {
    render(<AppHeader />);
    const select = screen.getByLabelText("プロジェクト選択") as HTMLSelectElement;
    expect(select.options[select.selectedIndex].text).toBe("マイプロジェクト");
  });

  it("creates a project via prompt", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("新案件A");
    render(<AppHeader />);
    await userEvent.click(screen.getByRole("button", { name: "+新規" }));
    await waitFor(() => {
      expect(useStore.getState().projects.some((p) => p.name === "新案件A")).toBe(true);
    });
  });

  it("switches project via selector", async () => {
    await useStore.getState().createProject("案件B");
    render(<AppHeader />);
    const select = screen.getByLabelText("プロジェクト選択");
    const first = useStore.getState().projects[0];
    await userEvent.selectOptions(select, first.id);
    expect(useStore.getState().currentProjectId).toBe(first.id);
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- AppHeader` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/components/AppHeader.tsx`:

```tsx
import { useStore } from "../store/useStore";

export function AppHeader() {
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const saveError = useStore((s) => s.saveError);
  const createProject = useStore((s) => s.createProject);
  const switchProject = useStore((s) => s.switchProject);
  const removeProject = useStore((s) => s.removeProject);

  const onCreate = () => {
    const name = window.prompt("プロジェクト名を入力してください");
    if (name && name.trim()) void createProject(name.trim());
  };

  const onRemove = () => {
    const p = projects.find((x) => x.id === currentProjectId);
    if (!p) return;
    if (window.confirm(`プロジェクト「${p.name}」を削除しますか?この操作は元に戻せません。`)) {
      void removeProject(p.id);
    }
  };

  return (
    <header className="app-header">
      <h1 className="app-title">Ganttline</h1>
      <select
        aria-label="プロジェクト選択"
        value={currentProjectId ?? ""}
        onChange={(e) => void switchProject(e.target.value)}
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button onClick={onCreate}>+新規</button>
      <button onClick={onRemove}>削除</button>
      <span className="spacer" />
      <button disabled title="後続タスクで実装">Excel出力</button>
      <button disabled title="後続タスクで実装">バックアップ</button>
      <button disabled title="後続タスクで実装">復元</button>
      {saveError && <span className="save-error">⚠ 保存に失敗しています</span>}
    </header>
  );
}
```

`src/components/GanttPage.tsx`(この時点では枠のみ):

```tsx
export function GanttPage() {
  return (
    <div className="gantt-page">
      <div className="pane-grid" data-testid="pane-grid" />
      <div className="splitter" />
      <div className="pane-chart" data-testid="pane-chart" />
    </div>
  );
}
```

`src/App.tsx`:

```tsx
import { useEffect } from "react";
import { useStore } from "./store/useStore";
import { AppHeader } from "./components/AppHeader";
import { GanttPage } from "./components/GanttPage";

export default function App() {
  const init = useStore((s) => s.init);
  useEffect(() => {
    void init();
  }, [init]);
  return (
    <div className="app-root">
      <AppHeader />
      <GanttPage />
    </div>
  );
}
```

`src/main.tsx` のCSS importを `import "./styles.css";` に差し替え、`src/App.css` / `src/index.css` を削除。

`src/styles.css`(アプリ全体のスタイルをここに集約。後続Taskのクラスも先に定義しておく):

```css
* { box-sizing: border-box; }
html, body, #root { height: 100%; margin: 0; }
body { font-family: "Hiragino Sans", "Yu Gothic UI", Meiryo, sans-serif; font-size: 13px; color: #222; }

.app-root { display: flex; flex-direction: column; height: 100%; }
.app-header { display: flex; align-items: center; gap: 8px; padding: 6px 12px; border-bottom: 1px solid #ccc; background: #f7f7f7; }
.app-title { font-size: 15px; margin: 0 8px 0 0; }
.app-header .spacer { flex: 1; }
.save-error { color: #c00; font-weight: bold; }

.gantt-page { display: flex; flex: 1; min-height: 0; }
.pane-grid { overflow: auto; }
.splitter { width: 5px; cursor: col-resize; background: #ddd; flex: none; }
.pane-chart { flex: 1; overflow: auto; position: relative; }

/* ---- grid ---- */
.task-grid { outline: none; border-collapse: collapse; user-select: none; }
.task-grid th { position: sticky; top: 0; background: #eef1f5; border: 1px solid #ccc; padding: 2px 4px; font-weight: normal; z-index: 2; height: 47px; }
.task-grid td { border: 1px solid #ddd; padding: 0 4px; height: 28px; white-space: nowrap; overflow: hidden; }
.task-grid td.selected { outline: 2px solid #1a73e8; outline-offset: -2px; }
.task-grid td.readonly { background: #f3f3f3; color: #666; }
.task-grid td.invalid { outline: 2px solid #c00; outline-offset: -2px; }
.task-grid .rownum { background: #eef1f5; text-align: center; color: #666; cursor: grab; width: 34px; }
.task-grid input { width: 100%; height: 100%; border: none; outline: none; font: inherit; padding: 0; background: #fff; }
.name-cell { display: flex; align-items: center; gap: 2px; }
.collapse-toggle { cursor: pointer; width: 14px; text-align: center; color: #555; flex: none; }
.drop-above { box-shadow: inset 0 2px 0 #1a73e8; }
.drop-below { box-shadow: inset 0 -2px 0 #1a73e8; }

/* ---- context menu ---- */
.context-menu { position: fixed; background: #fff; border: 1px solid #bbb; box-shadow: 2px 2px 6px rgba(0,0,0,.2); z-index: 10; min-width: 160px; }
.context-menu button { display: block; width: 100%; text-align: left; border: none; background: none; padding: 6px 12px; font: inherit; cursor: pointer; }
.context-menu button:hover { background: #e8f0fe; }

/* ---- chart ---- */
.chart-header { position: sticky; top: 0; background: #eef1f5; z-index: 2; }
.chart-month-row, .chart-day-row { display: flex; height: 24px; }
.chart-month-cell { border-right: 1px solid #ccc; border-bottom: 1px solid #ccc; font-size: 11px; padding-left: 4px; overflow: hidden; flex: none; }
.chart-day-cell { width: 24px; flex: none; text-align: center; font-size: 11px; border-right: 1px solid #ddd; border-bottom: 1px solid #ccc; }
.chart-day-cell.weekend { background: #e2e2e2; }
.chart-body { position: relative; }
.chart-row { position: relative; height: 28px; border-bottom: 1px solid #eee; }
.weekend-stripe { position: absolute; top: 0; bottom: 0; background: rgba(0,0,0,.06); pointer-events: none; }
.today-line { position: absolute; top: 0; bottom: 0; width: 2px; background: #e53935; z-index: 3; pointer-events: none; }
.gantt-bar { position: absolute; top: 5px; height: 18px; border-radius: 3px; background: #4a90d9; cursor: grab; }
.gantt-bar.delayed { background: #d9534f; }
.gantt-bar.parent { top: 9px; height: 8px; background: #2e5f8a; border-radius: 2px; cursor: default; }
.gantt-bar .progress-fill { position: absolute; left: 0; top: 0; bottom: 0; background: rgba(0,0,0,.35); border-radius: 3px 0 0 3px; pointer-events: none; }
.gantt-bar .handle { position: absolute; top: 0; bottom: 0; width: 6px; cursor: ew-resize; }
.gantt-bar .handle.left { left: 0; }
.gantt-bar .handle.right { right: 0; }
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- AppHeader` → Expected: PASS (3 tests)
Run: `npm run dev` → ブラウザで http://localhost:5173 を開き、ヘッダーと空の2ペインが表示されること

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: アプリ骨格(ヘッダー・プロジェクト管理・レイアウト)"
```

---

### Task 10: Excel風グリッド(セル移動・直接編集)

**Files:**
- Create: `src/components/grid/columns.ts`, `src/components/grid/TaskGrid.tsx`, `src/components/grid/GridCell.tsx`
- Modify: `src/components/GanttPage.tsx`(pane-gridにTaskGridを挿入)
- Test: `src/components/grid/TaskGrid.test.tsx`

**Interfaces:**
- Consumes: `useStore`, `visibleRows`, `RowView`, `parseDateInput`, `Cell`
- Produces:
  - `columns.ts`: `export const COLUMNS = [{ key: "name", label: "タスク名" }, { key: "startDate", label: "開始日" }, { key: "endDate", label: "終了日" }, { key: "duration", label: "日数" }, { key: "progress", label: "進捗%" }, { key: "assignee", label: "担当者" }, { key: "note", label: "備考" }] as const`(colインデックスはこの順)
  - `TaskGrid`: `data-testid="task-grid"` のtable。キーボード仕様は下記テスト参照
  - `commitCellEdit(row: RowView, colKey: string, text: string, baseYear: number): { patch: Partial<Task> } | { error: "invalid" } | { warning: string; patch: Partial<Task> }`(columns.tsからexport。セル編集確定ロジックの純粋関数)

**キーボード仕様(非編集時):** 矢印=移動 / Tab=右(Shift+Tabで左) / Enter=下 / F2=編集開始 / 印字可能キー=その文字で編集開始 / Delete・Backspace=セル値クリア / Ctrl+Z=undo / Ctrl+Shift+Z・Ctrl+Y=redo。**編集時:** Enter=確定して下へ / Tab=確定して右へ / Esc=キャンセル / blur=確定。

- [ ] **Step 1: 失敗するテストを書く**

`src/components/grid/TaskGrid.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { TaskGrid } from "./TaskGrid";
import { commitCellEdit } from "./columns";
import { visibleRows } from "../../logic/tree";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

beforeEach(() => {
  useStore.setState({
    projects: [
      {
        id: "p1",
        name: "P",
        startDate: "2026-07-01",
        endDate: "2026-08-31",
        createdAt: "",
        updatedAt: "",
      },
    ],
    currentProjectId: "p1",
    tasks: [
      T({ id: "a", name: "設計", order: 0, startDate: "2026-07-21", endDate: "2026-07-25", progress: 40 }),
      T({ id: "b", name: "実装", order: 1 }),
    ],
    selection: { row: 0, col: 0 },
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("TaskGrid keyboard", () => {
  it("arrow keys move selection", () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowDown" });
    expect(useStore.getState().selection).toEqual({ row: 1, col: 0 });
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    expect(useStore.getState().selection).toEqual({ row: 1, col: 1 });
    fireEvent.keyDown(grid, { key: "ArrowUp" });
    fireEvent.keyDown(grid, { key: "ArrowUp" }); // clamp at 0
    expect(useStore.getState().selection).toEqual({ row: 0, col: 1 });
  });

  it("typing starts editing and Enter commits then moves down", async () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "画" });
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "面設計{Enter}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe("画面設計");
    expect(useStore.getState().selection).toEqual({ row: 1, col: 0 });
  });

  it("Escape cancels editing", async () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "F2" });
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "xxx{Escape}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.name).toBe("設計");
    expect(useStore.getState().editing).toBeNull();
  });

  it("Delete clears cell value", () => {
    render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // col1 = startDate
    fireEvent.keyDown(grid, { key: "Delete" });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBeNull();
  });
});

describe("commitCellEdit", () => {
  const row = () => visibleRows(useStore.getState().tasks)[0];

  it("parses date input", () => {
    expect(commitCellEdit(row(), "startDate", "7/22", 2026)).toEqual({ patch: { startDate: "2026-07-22" } });
  });
  it("rejects invalid date", () => {
    expect(commitCellEdit(row(), "startDate", "abc", 2026)).toEqual({ error: "invalid" });
  });
  it("warns when start exceeds end but keeps value", () => {
    const r = commitCellEdit(row(), "startDate", "2026-08-01", 2026);
    expect(r).toMatchObject({ patch: { startDate: "2026-08-01" } });
    expect("warning" in r).toBe(true);
  });
  it("clamps progress to 0-100 and rejects non-numeric", () => {
    expect(commitCellEdit(row(), "progress", "150", 2026)).toEqual({ patch: { progress: 100 } });
    expect(commitCellEdit(row(), "progress", "abc", 2026)).toEqual({ error: "invalid" });
  });
  it("empty date clears", () => {
    expect(commitCellEdit(row(), "startDate", "", 2026)).toEqual({ patch: { startDate: null } });
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- TaskGrid` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/components/grid/columns.ts`:

```ts
import type { Task } from "../../types";
import type { RowView } from "../../logic/tree";
import { parseDateInput } from "../../logic/dates";

export const COLUMNS = [
  { key: "name", label: "タスク名" },
  { key: "startDate", label: "開始日" },
  { key: "endDate", label: "終了日" },
  { key: "duration", label: "日数" },
  { key: "progress", label: "進捗%" },
  { key: "assignee", label: "担当者" },
  { key: "note", label: "備考" },
] as const;

export type ColKey = (typeof COLUMNS)[number]["key"];

/** 親タスク行で編集不可の列。durationは常に編集不可。 */
export function isReadonly(row: RowView, colKey: ColKey): boolean {
  if (colKey === "duration") return true;
  return row.hasChildren && (colKey === "startDate" || colKey === "endDate" || colKey === "progress");
}

export function cellText(row: RowView, colKey: ColKey): string {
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
```

`src/components/grid/GridCell.tsx`:

```tsx
import { useEffect, useRef, useState } from "react";

interface Props {
  value: string;
  initialText?: string;
  onCommit(text: string, move: "down" | "right" | "none"): void;
  onCancel(): void;
}

/** 編集中セルの入力欄。initialTextがあればその文字から入力開始(Excelの上書き入力)。 */
export function CellEditor({ value, initialText, onCommit, onCancel }: Props) {
  const [text, setText] = useState(initialText ?? value);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    if (initialText === undefined) ref.current?.select();
  }, [initialText]);

  const commit = (move: "down" | "right" | "none") => {
    if (done.current) return;
    done.current = true;
    onCommit(text, move);
  };

  return (
    <input
      ref={ref}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit("down");
        else if (e.key === "Tab") {
          e.preventDefault();
          commit("right");
        } else if (e.key === "Escape") {
          done.current = true;
          onCancel();
        }
      }}
      onBlur={() => commit("none")}
    />
  );
}
```

`src/components/grid/TaskGrid.tsx`:

```tsx
import { useState } from "react";
import { useStore } from "../../store/useStore";
import { visibleRows } from "../../logic/tree";
import { COLUMNS, cellText, isReadonly, commitCellEdit } from "./columns";
import { CellEditor } from "./GridCell";

export function TaskGrid() {
  const tasks = useStore((s) => s.tasks);
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const selection = useStore((s) => s.selection);
  const editing = useStore((s) => s.editing);
  const setSelection = useStore((s) => s.setSelection);
  const startEditing = useStore((s) => s.startEditing);
  const stopEditing = useStore((s) => s.stopEditing);
  const updateTask = useStore((s) => s.updateTask);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);

  const [invalidCell, setInvalidCell] = useState<{ row: number; col: number } | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const rows = visibleRows(tasks);
  const project = projects.find((p) => p.id === currentProjectId);
  const baseYear = project ? Number(project.startDate.slice(0, 4)) : new Date().getFullYear();

  const move = (dr: number, dc: number) => {
    if (!selection) return;
    setSelection({
      row: Math.max(0, Math.min(rows.length - 1, selection.row + dr)),
      col: Math.max(0, Math.min(COLUMNS.length - 1, selection.col + dc)),
    });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (editing || !selection) return;
    const row = rows[selection.row];
    const colKey = COLUMNS[selection.col].key;
    const readonly = row ? isReadonly(row, colKey) : true;

    if (e.key === "ArrowDown") move(1, 0);
    else if (e.key === "ArrowUp") move(-1, 0);
    else if (e.key === "ArrowRight") move(0, 1);
    else if (e.key === "ArrowLeft") move(0, -1);
    else if (e.key === "Tab") {
      e.preventDefault();
      move(0, e.shiftKey ? -1 : 1);
    } else if (e.key === "Enter") move(1, 0);
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && e.shiftKey) redo();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") undo();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") redo();
    else if (e.key === "F2" && !readonly) startEditing();
    else if ((e.key === "Delete" || e.key === "Backspace") && row && !readonly) {
      const r = commitCellEdit(row, colKey, "", baseYear);
      if ("patch" in r) updateTask(row.task.id, r.patch);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !readonly) {
      e.preventDefault();
      startEditing(e.key);
    } else {
      return;
    }
    e.preventDefault?.();
  };

  const commit = (text: string, moveDir: "down" | "right" | "none") => {
    if (!selection) return;
    const row = rows[selection.row];
    const colKey = COLUMNS[selection.col].key;
    const result = commitCellEdit(row, colKey, text, baseYear);
    stopEditing();
    setWarning(null);
    if ("error" in result) {
      setInvalidCell(selection);
      setTimeout(() => setInvalidCell(null), 1200);
      return;
    }
    if ("warning" in result) setWarning(result.warning);
    updateTask(row.task.id, result.patch);
    if (moveDir === "down") move(1, 0);
    else if (moveDir === "right") move(0, 1);
  };

  return (
    <div>
      {warning && <div className="save-error">⚠ {warning}</div>}
      <table className="task-grid" data-testid="task-grid" tabIndex={0} onKeyDown={onKeyDown}>
        <thead>
          <tr>
            <th className="rownum">#</th>
            {COLUMNS.map((c) => (
              <th key={c.key}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={row.task.id} data-row={ri}>
              <td className="rownum">{ri + 1}</td>
              {COLUMNS.map((c, ci) => {
                const sel = selection?.row === ri && selection?.col === ci;
                const readonly = isReadonly(row, c.key);
                const cls = [
                  sel ? "selected" : "",
                  readonly ? "readonly" : "",
                  invalidCell?.row === ri && invalidCell?.col === ci ? "invalid" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <td
                    key={c.key}
                    className={cls}
                    onClick={() => setSelection({ row: ri, col: ci })}
                    onDoubleClick={() => {
                      setSelection({ row: ri, col: ci });
                      if (!readonly) startEditing();
                    }}
                  >
                    {sel && editing ? (
                      <CellEditor
                        value={c.key === "name" ? row.task.name : cellText(row, c.key)}
                        initialText={editing.initialText}
                        onCommit={commit}
                        onCancel={stopEditing}
                      />
                    ) : c.key === "name" ? (
                      <span className="name-cell" style={{ paddingLeft: row.depth * 16 }}>
                        {row.hasChildren ? (
                          <span
                            className="collapse-toggle"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTask(row.task.id, { collapsed: !row.task.collapsed });
                            }}
                          >
                            {row.task.collapsed ? "▶" : "▼"}
                          </span>
                        ) : (
                          <span className="collapse-toggle" />
                        )}
                        {row.task.name}
                      </span>
                    ) : (
                      cellText(row, c.key)
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

`src/components/GanttPage.tsx` を更新:

```tsx
import { TaskGrid } from "./grid/TaskGrid";

export function GanttPage() {
  return (
    <div className="gantt-page">
      <div className="pane-grid" data-testid="pane-grid" style={{ width: 560, flex: "none" }}>
        <TaskGrid />
      </div>
      <div className="splitter" />
      <div className="pane-chart" data-testid="pane-chart" />
    </div>
  );
}
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- TaskGrid` → Expected: PASS (9 tests)
Run: `npm run dev` → グリッドで矢印移動・入力・折りたたみが動くこと

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: Excel風グリッド(セル移動・直接編集・折りたたみ)"
```

---

### Task 11: 行コンテキストメニューと行ドラッグ並べ替え

**Files:**
- Create: `src/components/grid/RowContextMenu.tsx`
- Modify: `src/components/grid/TaskGrid.tsx`
- Test: `src/components/grid/RowContextMenu.test.tsx`

**Interfaces:**
- Consumes: `insertSibling`, `deleteSubtree`, `moveTask`, `indentTask`, `outdentTask`, `makeTask`, `useStore.applyTasks`
- Produces: `RowContextMenu`(props: `{ x: number; y: number; taskId: string; onClose(): void }`)。メニュー項目: 上に行を挿入 / 下に行を挿入 / 行を削除 / 子タスクにする / 階層を上げる

- [ ] **Step 1: 失敗するテストを書く**

`src/components/grid/RowContextMenu.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { TaskGrid } from "./TaskGrid";
import { visibleRows } from "../../logic/tree";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

beforeEach(() => {
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: "2026-07-01", endDate: "2026-08-31", createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [T({ id: "a", name: "設計", order: 0 }), T({ id: "b", name: "実装", order: 1 })],
    selection: { row: 0, col: 0 },
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

const ids = () => visibleRows(useStore.getState().tasks).map((r) => r.task.id);

describe("RowContextMenu", () => {
  async function openMenuOnRow(rowIndex: number) {
    render(<TaskGrid />);
    const rownums = screen.getAllByText(String(rowIndex + 1), { selector: "td.rownum" });
    await userEvent.pointer({ keys: "[MouseRight]", target: rownums[0] });
  }

  it("inserts row below", async () => {
    await openMenuOnRow(0);
    await userEvent.click(screen.getByRole("button", { name: "下に行を挿入" }));
    expect(useStore.getState().tasks).toHaveLength(3);
    expect(ids()[0]).toBe("a");
    expect(ids()[2]).toBe("b");
  });

  it("deletes row", async () => {
    await openMenuOnRow(1);
    await userEvent.click(screen.getByRole("button", { name: "行を削除" }));
    expect(ids()).toEqual(["a"]);
  });

  it("indents row (子タスクにする)", async () => {
    await openMenuOnRow(1);
    await userEvent.click(screen.getByRole("button", { name: "子タスクにする" }));
    expect(useStore.getState().tasks.find((t) => t.id === "b")!.parentId).toBe("a");
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- RowContextMenu` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/components/grid/RowContextMenu.tsx`:

```tsx
import { useEffect } from "react";
import { useStore } from "../../store/useStore";
import {
  insertSibling,
  deleteSubtree,
  indentTask,
  outdentTask,
  makeTask,
} from "../../logic/tree";

interface Props {
  x: number;
  y: number;
  taskId: string;
  onClose(): void;
}

export function RowContextMenu({ x, y, taskId, onClose }: Props) {
  const tasks = useStore((s) => s.tasks);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const applyTasks = useStore((s) => s.applyTasks);

  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [onClose]);

  if (!currentProjectId) return null;

  const act = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div className="context-menu" style={{ left: x, top: y }}>
      <button onClick={act(() => applyTasks(insertSibling(tasks, taskId, "above", makeTask(currentProjectId, null))))}>
        上に行を挿入
      </button>
      <button onClick={act(() => applyTasks(insertSibling(tasks, taskId, "below", makeTask(currentProjectId, null))))}>
        下に行を挿入
      </button>
      <button onClick={act(() => applyTasks(deleteSubtree(tasks, taskId)))}>行を削除</button>
      <button onClick={act(() => applyTasks(indentTask(tasks, taskId)))}>子タスクにする</button>
      <button onClick={act(() => applyTasks(outdentTask(tasks, taskId)))}>階層を上げる</button>
    </div>
  );
}
```

`TaskGrid.tsx` への変更:

1. import追加: `import { RowContextMenu } from "./RowContextMenu";` と `import { moveTask } from "../../logic/tree";` と `const applyTasks = useStore((s) => s.applyTasks);`
2. state追加:

```tsx
const [menu, setMenu] = useState<{ x: number; y: number; taskId: string } | null>(null);
const [dragRowId, setDragRowId] = useState<string | null>(null);
const [dropTarget, setDropTarget] = useState<{ taskId: string; position: "above" | "below" } | null>(null);
```

3. 行番号セル(`<td className="rownum">`)を次に差し替え:

```tsx
<td
  className="rownum"
  draggable
  onContextMenu={(e) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, taskId: row.task.id });
  }}
  onDragStart={() => setDragRowId(row.task.id)}
  onDragEnd={() => {
    setDragRowId(null);
    setDropTarget(null);
  }}
>
  {ri + 1}
</td>
```

4. `<tr>` を次に差し替え(ドロップ受け入れ):

```tsx
<tr
  key={row.task.id}
  data-row={ri}
  className={
    dropTarget?.taskId === row.task.id
      ? dropTarget.position === "above"
        ? "drop-above"
        : "drop-below"
      : ""
  }
  onDragOver={(e) => {
    if (!dragRowId) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY < rect.top + rect.height / 2 ? "above" : "below";
    setDropTarget({ taskId: row.task.id, position });
  }}
  onDrop={(e) => {
    e.preventDefault();
    if (dragRowId && dropTarget) {
      applyTasks(moveTask(tasks, dragRowId, dropTarget.taskId, dropTarget.position));
    }
    setDragRowId(null);
    setDropTarget(null);
  }}
>
```

5. コンポーネント末尾(`</table>` の後)にメニュー描画を追加:

```tsx
{menu && <RowContextMenu x={menu.x} y={menu.y} taskId={menu.taskId} onClose={() => setMenu(null)} />}
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- RowContextMenu` → Expected: PASS (3 tests)
Run: `npm test` → 全テストPASS
Run: `npm run dev` → 右クリックメニューと行番号ドラッグで並べ替えが動くこと

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: 行コンテキストメニューとドラッグ並べ替え"
```

---

### Task 12: ガントチャート描画(カレンダー・バー・今日線・遅れ色)

**Files:**
- Create: `src/components/chart/constants.ts`, `src/components/chart/GanttChart.tsx`, `src/components/chart/GanttBar.tsx`
- Modify: `src/components/GanttPage.tsx`(pane-chartにGanttChartを挿入)
- Test: `src/components/chart/GanttChart.test.tsx`

**Interfaces:**
- Consumes: `useStore`, `visibleRows`, `isDelayed`, `eachDay`, `diffDays`, `isWeekend`, `todayStr`
- Produces:
  - `constants.ts`: `export const DAY_W = 24; export const ROW_H = 28;`
  - `GanttChart`: props不要(storeから取得)。`data-testid="gantt-chart"`。カレンダー範囲は「プロジェクト表示範囲とタスク日付範囲の和集合」
  - `GanttBar`: props `{ row: RowView; chartStart: string; today: string }`。`data-testid="bar-{taskId}"`、遅れ時はclass `delayed`、親はclass `parent`

- [ ] **Step 1: 失敗するテストを書く**

`src/components/chart/GanttChart.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Task } from "../../types";
import { useStore } from "../../store/useStore";
import { GanttChart } from "./GanttChart";
import { DAY_W } from "./constants";
import { todayStr, addDays } from "../../logic/dates";

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

const today = todayStr();

beforeEach(() => {
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: today, endDate: addDays(today, 13), createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [
      // 進行中で進捗0 → 遅れ
      T({ id: "late", name: "遅れ", order: 0, startDate: addDays(today, -2), endDate: addDays(today, 2), progress: 0 }),
      // 未来タスク → 遅れではない
      T({ id: "future", name: "未来", order: 1, startDate: addDays(today, 5), endDate: addDays(today, 7), progress: 0 }),
      T({ id: "nodate", name: "日付なし", order: 2 }),
    ],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("GanttChart", () => {
  it("renders bars only for rows with dates", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("bar-late")).toBeInTheDocument();
    expect(screen.getByTestId("bar-future")).toBeInTheDocument();
    expect(screen.queryByTestId("bar-nodate")).toBeNull();
  });

  it("marks delayed bar with delayed class", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("bar-late").className).toContain("delayed");
    expect(screen.getByTestId("bar-future").className).not.toContain("delayed");
  });

  it("positions bar by day offset", () => {
    render(<GanttChart />);
    // chartStartはタスク最小日 = today-2 → futureバーのleftは7日分
    const bar = screen.getByTestId("bar-future");
    expect(bar.style.left).toBe(`${7 * DAY_W}px`);
    expect(bar.style.width).toBe(`${3 * DAY_W}px`);
  });

  it("renders today line", () => {
    render(<GanttChart />);
    expect(screen.getByTestId("today-line")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- GanttChart` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/components/chart/constants.ts`:

```ts
export const DAY_W = 24;
export const ROW_H = 28;
```

`src/components/chart/GanttBar.tsx`(この時点ではドラッグなし。Task 13で追加):

```tsx
import type { RowView } from "../../logic/tree";
import { diffDays } from "../../logic/dates";
import { isDelayed } from "../../logic/delay";
import { DAY_W } from "./constants";

interface Props {
  row: RowView;
  chartStart: string;
  today: string;
}

export function GanttBar({ row, chartStart, today }: Props) {
  if (!row.start || !row.end) return null;
  const left = diffDays(chartStart, row.start) * DAY_W;
  const width = (diffDays(row.start, row.end) + 1) * DAY_W;
  const delayed = isDelayed(row.start, row.end, row.progress, today);
  const cls = ["gantt-bar", delayed ? "delayed" : "", row.hasChildren ? "parent" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cls} data-testid={`bar-${row.task.id}`} style={{ left, width }}>
      {row.progress > 0 && (
        <div className="progress-fill" style={{ width: `${row.progress}%` }} />
      )}
    </div>
  );
}
```

`src/components/chart/GanttChart.tsx`:

```tsx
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
```

`src/components/GanttPage.tsx` の `pane-chart` に挿入:

```tsx
<div className="pane-chart" data-testid="pane-chart">
  <GanttChart />
</div>
```

(import追加: `import { GanttChart } from "./chart/GanttChart";`)

- [ ] **Step 4: パスを確認**

Run: `npm test -- GanttChart` → Expected: PASS (4 tests)
Run: `npm run dev` → カレンダー・バー・今日線・土日グレー・遅れ赤が表示されること

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: ガントチャート描画(カレンダー・バー・今日線・遅れ色分け)"
```

---

### Task 13: バーのドラッグ移動・リサイズ

**Files:**
- Modify: `src/components/chart/GanttBar.tsx`
- Test: 動作確認は手動(ドラッグ計算はTask 6でテスト済み)。既存テストが壊れないことを確認

**Interfaces:**
- Consumes: `applyBarDrag`, `DragMode`, `useStore.updateTask`
- Produces: バー本体ドラッグ=期間移動、左右端6pxのハンドルドラッグ=開始/終了日変更。親バー(hasChildren)はドラッグ不可

- [ ] **Step 1: GanttBar.tsxを差し替え**

```tsx
import { useRef, useState } from "react";
import type { RowView } from "../../logic/tree";
import { diffDays } from "../../logic/dates";
import { isDelayed } from "../../logic/delay";
import { applyBarDrag, type DragMode } from "../../logic/barDrag";
import { useStore } from "../../store/useStore";
import { DAY_W } from "./constants";

interface Props {
  row: RowView;
  chartStart: string;
  today: string;
}

export function GanttBar({ row, chartStart, today }: Props) {
  const updateTask = useStore((s) => s.updateTask);
  const [preview, setPreview] = useState<{ start: string; end: string } | null>(null);
  const dragState = useRef<{ mode: DragMode; originX: number } | null>(null);

  if (!row.start || !row.end) return null;
  const start = preview?.start ?? row.start;
  const end = preview?.end ?? row.end;
  const left = diffDays(chartStart, start) * DAY_W;
  const width = (diffDays(start, end) + 1) * DAY_W;
  const delayed = isDelayed(row.start, row.end, row.progress, today);
  const draggable = !row.hasChildren;

  const onPointerDown = (mode: DragMode) => (e: React.PointerEvent) => {
    if (!draggable) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragState.current = { mode, originX: e.clientX };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragState.current || !row.start || !row.end) return;
    const dayDelta = Math.round((e.clientX - dragState.current.originX) / DAY_W);
    setPreview(applyBarDrag(row.start, row.end, dragState.current.mode, dayDelta));
  };

  const onPointerUp = () => {
    if (dragState.current && preview) {
      updateTask(row.task.id, { startDate: preview.start, endDate: preview.end });
    }
    dragState.current = null;
    setPreview(null);
  };

  const cls = ["gantt-bar", delayed ? "delayed" : "", row.hasChildren ? "parent" : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={cls}
      data-testid={`bar-${row.task.id}`}
      style={{ left, width }}
      onPointerDown={onPointerDown("move")}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      {row.progress > 0 && <div className="progress-fill" style={{ width: `${row.progress}%` }} />}
      {draggable && (
        <>
          <div className="handle left" onPointerDown={onPointerDown("resize-start")} />
          <div className="handle right" onPointerDown={onPointerDown("resize-end")} />
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 2: 既存テストが壊れていないことを確認**

Run: `npm test`
Expected: 全テストPASS

- [ ] **Step 3: 手動確認**

Run: `npm run dev`
確認: バー本体ドラッグで期間移動しグリッドの日付が変わる / 端ドラッグで開始・終了日が個別に変わる / 開始>終了にはならない / 親バーはドラッグできない

- [ ] **Step 4: Commit**

```bash
git add src/components/chart/GanttBar.tsx
git commit -m "feat: ガントバーのドラッグ移動・リサイズ"
```

---

### Task 14: 左右ペインの同期スクロールとスプリッター

**Files:**
- Modify: `src/components/GanttPage.tsx`
- Test: 手動確認(スクロール同期はjsdomで検証不能)。既存テストが壊れないことを確認

**Interfaces:**
- Consumes: `TaskGrid`, `GanttChart`
- Produces: 縦スクロール同期済みの2ペイン+ドラッグで幅調整できるスプリッター

- [ ] **Step 1: GanttPage.tsxを差し替え**

```tsx
import { useRef, useState } from "react";
import { TaskGrid } from "./grid/TaskGrid";
import { GanttChart } from "./chart/GanttChart";

export function GanttPage() {
  const [gridWidth, setGridWidth] = useState(560);
  const gridRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const syncing = useRef(false);

  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to || syncing.current) return;
    syncing.current = true;
    to.scrollTop = from.scrollTop;
    requestAnimationFrame(() => {
      syncing.current = false;
    });
  };

  const onSplitterDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = gridWidth;
    const onMove = (ev: PointerEvent) => {
      setGridWidth(Math.max(200, Math.min(900, startW + ev.clientX - startX)));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div className="gantt-page">
      <div
        ref={gridRef}
        className="pane-grid"
        data-testid="pane-grid"
        style={{ width: gridWidth, flex: "none" }}
        onScroll={() => sync(gridRef.current, chartRef.current)}
      >
        <TaskGrid />
      </div>
      <div className="splitter" onPointerDown={onSplitterDown} />
      <div
        ref={chartRef}
        className="pane-chart"
        data-testid="pane-chart"
        onScroll={() => sync(chartRef.current, gridRef.current)}
      >
        <GanttChart />
      </div>
    </div>
  );
}
```

- [ ] **Step 2: テスト確認**

Run: `npm test` → Expected: 全テストPASS

- [ ] **Step 3: 手動確認**

Run: `npm run dev`
確認: タスクを30行ほど作り、左右どちらをスクロールしてももう一方が追従する / スプリッターで幅調整できる / グリッドヘッダー(高さ47px)とチャートヘッダー(24px×2段)の行位置がずれない

- [ ] **Step 4: Commit**

```bash
git add src/components/GanttPage.tsx
git commit -m "feat: 左右ペイン同期スクロールとスプリッター"
```

---

### Task 15: Excel出力(ガントチャート付き.xlsx)

**Files:**
- Create: `src/excel/exportXlsx.ts`
- Modify: `src/components/AppHeader.tsx`(Excel出力ボタンを配線)
- Test: `src/excel/exportXlsx.test.ts`

**Interfaces:**
- Consumes: `Project`, `Task`, `visibleRows(tasks, false)`, `eachDay`, `isWeekend`, `isDelayed`, `todayStr`
- Produces:
  - `buildWorkbook(project: Project, tasks: Task[], today: string): Promise<ExcelJS.Workbook>`(テスト対象の純粋関数)
  - `exportXlsx(project: Project, tasks: Task[]): Promise<void>`(buildWorkbook→Blobダウンロード。ファイル名 `{プロジェクト名}_ガントチャート_{YYYYMMDD}.xlsx`)

**レイアウト:** 行1=月、行2=日+列見出し(A2:G2に No/タスク名/開始日/終了日/日数/進捗%/担当者)、行3以降=タスク(collapsed無視で全行)。H列以降が1日=1列。ウィンドウ枠固定 `xSplit:7, ySplit:2`。**塗り(ARGB):** 通常バー `FFC9DAF8`、通常の進捗済み部分 `FF6D9EEB`、遅れバー `FFF4CCCC`、遅れの進捗済み部分 `FFE06666`、土日列 `FFEFEFEF`。進捗済み部分 = 期間の先頭から `round(日数 × progress / 100)` 日分。階層はタスク名の先頭に深さ×半角スペース2個。

- [ ] **Step 1: 失敗するテストを書く**

`src/excel/exportXlsx.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { Project, Task } from "../types";
import { buildWorkbook } from "./exportXlsx";

const project: Project = {
  id: "p1",
  name: "テスト案件",
  startDate: "2026-07-20", // Mon
  endDate: "2026-07-26", // Sun
  createdAt: "",
  updatedAt: "",
};

function T(over: Partial<Task>): Task {
  return {
    id: over.id ?? crypto.randomUUID(),
    projectId: "p1",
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
  };
}

const tasks: Task[] = [
  T({ id: "a", name: "親", order: 0 }),
  T({ id: "a1", name: "子", parentId: "a", order: 0, startDate: "2026-07-20", endDate: "2026-07-23", progress: 50, assignee: "山田" }),
];

describe("buildWorkbook", () => {
  it("writes task list columns", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    expect(ws.getCell("B2").value).toBe("タスク名");
    expect(ws.getCell("B3").value).toBe("親");
    expect(ws.getCell("B4").value).toBe("  子"); // 半角スペース2個×深さでインデント
    expect(ws.getCell("C4").value).toBe("2026-07-20");
    expect(ws.getCell("E4").value).toBe(4);
    expect(ws.getCell("F4").value).toBe(50);
    expect(ws.getCell("G4").value).toBe("山田");
  });

  it("fills gantt cells: progressed=dark, remaining=light", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    // 子タスク行=4行目。7/20はH列。4日×50%=2日分が濃色
    const fillOf = (addr: string) =>
      (ws.getCell(addr).fill as { fgColor?: { argb?: string } })?.fgColor?.argb;
    expect(fillOf("H4")).toBe("FF6D9EEB"); // 7/20 progressed
    expect(fillOf("I4")).toBe("FF6D9EEB"); // 7/21 progressed
    expect(fillOf("J4")).toBe("FFC9DAF8"); // 7/22 remaining
    expect(fillOf("K4")).toBe("FFC9DAF8"); // 7/23 remaining
    expect(fillOf("L4")).toBeUndefined(); // 7/24 outside
  });

  it("uses red fills for delayed task", async () => {
    // 7/25時点でprogress50 → 遅れ
    const wb = await buildWorkbook(project, tasks, "2026-07-25");
    const ws = wb.worksheets[0];
    const fillOf = (addr: string) =>
      (ws.getCell(addr).fill as { fgColor?: { argb?: string } })?.fgColor?.argb;
    expect(fillOf("H4")).toBe("FFE06666");
    expect(fillOf("J4")).toBe("FFF4CCCC");
  });

  it("shades weekend header cells", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    // 7/25(土)はM列
    const fill = ws.getCell("M2").fill as { fgColor?: { argb?: string } };
    expect(fill?.fgColor?.argb).toBe("FFEFEFEF");
  });

  it("freezes panes at H3", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    expect(ws.views[0]).toMatchObject({ state: "frozen", xSplit: 7, ySplit: 2 });
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- exportXlsx` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/excel/exportXlsx.ts`:

```ts
import ExcelJS from "exceljs";
import type { Project, Task } from "../types";
import { visibleRows } from "../logic/tree";
import { eachDay, isWeekend, todayStr } from "../logic/dates";
import { isDelayed } from "../logic/delay";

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
  const DATE_COL0 = 8; // H列

  // 行2: 列見出し
  const headers = ["No", "タスク名", "開始日", "終了日", "日数", "進捗%", "担当者"];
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
    ws.getCell(r, 3).value = row.start ?? "";
    ws.getCell(r, 4).value = row.end ?? "";
    ws.getCell(r, 5).value = row.duration ?? "";
    ws.getCell(r, 6).value = row.progress;
    ws.getCell(r, 7).value = row.task.assignee;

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
  ws.getColumn(7).width = 10;
  for (let i = 0; i < days.length; i++) ws.getColumn(DATE_COL0 + i).width = 3.5;
  ws.views = [{ state: "frozen", xSplit: 7, ySplit: 2 }];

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
```

`AppHeader.tsx` のExcel出力ボタンを配線(disabledを外す):

```tsx
// import追加
import { exportXlsx } from "../excel/exportXlsx";
// コンポーネント内に追加
const tasks = useStore((s) => s.tasks);
const onExport = () => {
  const p = projects.find((x) => x.id === currentProjectId);
  if (p) void exportXlsx(p, tasks);
};
// ボタンを差し替え
<button onClick={onExport}>Excel出力</button>
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- exportXlsx` → Expected: PASS (5 tests)
Run: `npm run dev` → Excel出力ボタンで.xlsxがダウンロードされ、Excel/Numbersで開くとガントチャートが再現されていること(塗り・土日グレー・枠固定)

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: ガントチャート付きExcel出力"
```

---

### Task 16: JSONバックアップの書き出し・復元

**Files:**
- Create: `src/backup/backup.ts`
- Modify: `src/components/AppHeader.tsx`(バックアップ/復元ボタンを配線)
- Test: `src/backup/backup.test.ts`

**Interfaces:**
- Consumes: `repo.exportAll`, `repo.importAll`, `useStore.reloadFromDb`
- Produces:
  - `serializeBackup(data: { projects: Project[]; tasks: Task[] }): string`(バージョン付きJSON)
  - `parseBackup(json: string): { projects: Project[]; tasks: Task[] }`(形式不正は `throw new Error("バックアップファイルの形式が不正です")`)
  - `downloadBackup(): Promise<void>`(ファイル名 `ganttline_backup_{YYYYMMDD}.json`)
  - `restoreBackup(file: File): Promise<void>`(parse→importAll)

- [ ] **Step 1: 失敗するテストを書く**

`src/backup/backup.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { serializeBackup, parseBackup } from "./backup";
import type { Project, Task } from "../types";

const project: Project = {
  id: "p1",
  name: "P",
  startDate: "2026-07-01",
  endDate: "2026-08-31",
  createdAt: "c",
  updatedAt: "u",
};
const task: Task = {
  id: "t1",
  projectId: "p1",
  parentId: null,
  order: 0,
  name: "t",
  startDate: null,
  endDate: null,
  progress: 0,
  assignee: "",
  note: "",
  collapsed: false,
};

describe("backup", () => {
  it("round-trips", () => {
    const json = serializeBackup({ projects: [project], tasks: [task] });
    const parsed = parseBackup(json);
    expect(parsed.projects).toEqual([project]);
    expect(parsed.tasks).toEqual([task]);
  });

  it("rejects invalid json", () => {
    expect(() => parseBackup("not json")).toThrow();
    expect(() => parseBackup(JSON.stringify({ foo: 1 }))).toThrow("形式が不正");
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- backup` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/backup/backup.ts`:

```ts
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
```

`AppHeader.tsx` のバックアップ/復元ボタンを配線:

```tsx
// import追加
import { useRef } from "react";
import { downloadBackup, restoreBackup } from "../backup/backup";
// コンポーネント内に追加
const reloadFromDb = useStore((s) => s.reloadFromDb);
const fileRef = useRef<HTMLInputElement>(null);
const onRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  if (!window.confirm("現在の全データをバックアップの内容で置き換えます。よろしいですか?")) return;
  try {
    await restoreBackup(file);
    await reloadFromDb();
  } catch (err) {
    window.alert((err as Error).message);
  }
};
// ボタンを差し替え
<button onClick={() => void downloadBackup()}>バックアップ</button>
<button onClick={() => fileRef.current?.click()}>復元</button>
<input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => void onRestore(e)} />
```

- [ ] **Step 4: パスを確認**

Run: `npm test -- backup` → Expected: PASS (2 tests)
Run: `npm run dev` → バックアップDL→データ変更→復元で元に戻ること

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: JSONバックアップの書き出し・復元"
```

---

### Task 17: 初回サンプルプロジェクトと最終検証

**Files:**
- Create: `src/sample/sampleProject.ts`
- Modify: `src/store/useStore.ts`(init時の空DB向け生成をサンプルに差し替え)
- Modify: `src/smoke.test.ts` を削除
- Test: `src/sample/sampleProject.test.ts`

**Interfaces:**
- Consumes: `Project`, `Task`, `todayStr`, `addDays`
- Produces: `createSampleData(): { project: Project; tasks: Task[] }`(階層・進捗・遅れ例を含む8行前後のサンプル。日付は今日を基準に相対生成)

- [ ] **Step 1: 失敗するテストを書く**

`src/sample/sampleProject.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { createSampleData } from "./sampleProject";
import { visibleRows } from "../logic/tree";

describe("createSampleData", () => {
  it("creates project with hierarchical tasks", () => {
    const { project, tasks } = createSampleData();
    expect(project.name).toBe("サンプルプロジェクト");
    const rows = visibleRows(tasks);
    expect(rows.length).toBeGreaterThanOrEqual(6);
    expect(rows.some((r) => r.depth > 0)).toBe(true);
    expect(tasks.every((t) => t.projectId === project.id)).toBe(true);
  });
  it("includes an in-progress (delayed) example", () => {
    const { tasks } = createSampleData();
    expect(tasks.some((t) => t.progress > 0 && t.progress < 100)).toBe(true);
  });
});
```

- [ ] **Step 2: 失敗を確認**

Run: `npm test -- sampleProject` → Expected: FAIL

- [ ] **Step 3: 実装**

`src/sample/sampleProject.ts`:

```ts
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
```

`useStore.ts` の `init()` 内、空DB時の生成部分を差し替え:

```ts
// import追加
import { createSampleData } from "../sample/sampleProject";

// init() の projects.length === 0 ブロックを差し替え:
if (projects.length === 0) {
  const { project, tasks: sampleTasks } = createSampleData();
  await repo.saveProject(project);
  await repo.saveTasks(project.id, sampleTasks);
  projects = [project];
}
```

注意: `useStore.test.ts` の「init creates a default project」テストは名前が変わるため次のとおり修正:

```ts
it("init creates a sample project when db is empty", async () => {
  await useStore.getState().init();
  const s = useStore.getState();
  expect(s.projects).toHaveLength(1);
  expect(s.projects[0].name).toBe("サンプルプロジェクト");
  expect(s.currentProjectId).toBe(s.projects[0].id);
  expect(s.tasks.length).toBeGreaterThan(0);
});
```

`src/smoke.test.ts` を削除。

- [ ] **Step 4: 最終検証**

Run: `npm test` → Expected: 全テストPASS
Run: `npm run build` → Expected: エラーなし
Run: `npm run dev` → ブラウザで以下を通し確認:

1. 初回起動でサンプルプロジェクトが表示され、遅れタスク(DB設計)が赤い
2. セル移動・入力・Enter/Tab/Esc/F2/Delete が Excel風に動く
3. 右クリックで行挿入・削除・階層化、行番号ドラッグで並べ替え
4. バーのドラッグ移動・リサイズがグリッドに即反映
5. 折りたたみ▼で子タスクが隠れ、左右の行がずれない
6. リロードしてもデータが残る(IndexedDB保存)
7. Excel出力した.xlsxをExcelで開いてチャートが再現されている
8. バックアップ書き出し→復元が動く

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: 初回サンプルプロジェクトと最終調整"
```
