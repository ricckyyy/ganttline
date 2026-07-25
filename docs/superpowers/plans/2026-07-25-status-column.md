# ステータス列 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** グリッドとExcel出力に、進捗%から自動計算される読み取り専用の「ステータス」列を追加し、プロジェクトごとに閾値・名前をカスタマイズできる設定UI(サイドバー方式の設定モーダル)を用意する。

**Architecture:** ステータスはタスクに保存せず、`src/logic/status.ts` の純関数 `statusLabel(progress, statuses)` で表示のたびに導出する。閾値設定は `Project.statuses`(省略可能フィールド)としてDexieに永続化する。設定UIは今後カテゴリが増える前提で、`SettingsModal`(サイドバーでカテゴリ切替)+ カテゴリごとの詳細パネル(`StatusSettingsPanel`)という構造にする。

**Tech Stack:** React + TypeScript, Zustand, Dexie, ExcelJS, Vitest + Testing Library(既存スタックに追加ライブラリなし)

## Global Constraints

- 閾値は0〜100の整数、プロジェクト内で重複不可(spec: データモデル/設定UI節)
- ステータス名(label)は空文字不可(spec: 設定UI節)
- 判定ルール: `progress >= threshold` を満たす最大の `threshold` のラベルを採用(spec: ロジック節)
- `statuses` 未設定時はデフォルト3段階(`0%→未着手`, `1%→実施中`, `100%→完了`)を使う(spec: データモデル節)
- ステータス列はグリッド・Excel出力ともに常に読み取り専用(spec: 要件節)
- 設定モーダルはサイドバー方式(カテゴリ一覧+詳細を同時表示)。カテゴリ配列にエントリを足すだけで拡張できる構造にする(spec: 設定UI節)

---

### Task 1: ステータス判定ロジック

**Files:**
- Modify: `src/types.ts`
- Create: `src/logic/status.ts`
- Test: `src/logic/status.test.ts`

**Interfaces:**
- Produces: `export interface StatusRule { threshold: number; label: string }` (in `src/types.ts`)
- Produces: `Project.statuses?: StatusRule[]` (in `src/types.ts`)
- Produces: `export const DEFAULT_STATUSES: StatusRule[]` (in `src/logic/status.ts`)
- Produces: `export function statusLabel(progress: number, statuses?: StatusRule[]): string` (in `src/logic/status.ts`)

- [ ] **Step 1: Add `StatusRule` type and `Project.statuses` field**

Edit `src/types.ts` to match:

```ts
export interface Project {
  id: string;
  name: string;
  startDate: string; // カレンダー表示開始日 "YYYY-MM-DD"
  endDate: string;   // カレンダー表示終了日
  createdAt: string;
  updatedAt: string;
  statuses?: StatusRule[];
}

export interface StatusRule {
  threshold: number; // 0-100
  label: string;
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

- [ ] **Step 2: Write the failing test for `statusLabel`**

Create `src/logic/status.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { statusLabel } from "./status";

describe("statusLabel", () => {
  it("returns 未着手 at 0%", () => {
    expect(statusLabel(0)).toBe("未着手");
  });
  it("returns 実施中 at 1%", () => {
    expect(statusLabel(1)).toBe("実施中");
  });
  it("returns 実施中 at 49%", () => {
    expect(statusLabel(49)).toBe("実施中");
  });
  it("returns 実施中 at 99%", () => {
    expect(statusLabel(99)).toBe("実施中");
  });
  it("returns 完了 at 100%", () => {
    expect(statusLabel(100)).toBe("完了");
  });
  it("uses custom statuses when provided", () => {
    const custom = [
      { threshold: 0, label: "Todo" },
      { threshold: 50, label: "Doing" },
      { threshold: 100, label: "Done" },
    ];
    expect(statusLabel(50, custom)).toBe("Doing");
    expect(statusLabel(49, custom)).toBe("Todo");
  });
  it("falls back to default when statuses is an empty array", () => {
    expect(statusLabel(50, [])).toBe("実施中");
  });
  it("returns empty string when no rule's threshold is met", () => {
    expect(statusLabel(5, [{ threshold: 10, label: "X" }])).toBe("");
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test -- status.test.ts`
Expected: FAIL with "Failed to resolve import "./status""

- [ ] **Step 4: Implement `status.ts`**

Create `src/logic/status.ts`:

```ts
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
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- status.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 6: Commit**

```bash
git add src/types.ts src/logic/status.ts src/logic/status.test.ts
git commit -m "feat: add status derivation logic from progress thresholds"
```

---

### Task 2: グリッド列定義にステータス列を追加

**Files:**
- Modify: `src/components/grid/columns.ts`
- Test: `src/components/grid/columns.test.ts`

**Interfaces:**
- Consumes: `statusLabel(progress: number, statuses?: StatusRule[]): string` from `src/logic/status.ts` (Task 1)
- Consumes: `StatusRule` from `src/types.ts` (Task 1)
- Produces: `COLUMNS` now includes `{ key: "status", label: "ステータス" }` between `progress` and `assignee`
- Produces: `cellText(row: RowView, colKey: ColKey, statuses?: StatusRule[]): string` (new optional 3rd param, backward compatible)
- Produces: `isReadonly(row: RowView, colKey: ColKey): boolean` now returns `true` for `colKey === "status"` unconditionally

- [ ] **Step 1: Write the failing test**

Create `src/components/grid/columns.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import type { RowView } from "../../logic/tree";
import type { Task } from "../../types";
import { cellText, isReadonly } from "./columns";

function row(over: Partial<RowView> = {}): RowView {
  const task: Task = {
    id: "t1",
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
  };
  return {
    task,
    depth: 0,
    hasChildren: false,
    start: null,
    end: null,
    progress: 0,
    duration: null,
    ...over,
  };
}

describe("columns: status", () => {
  it("status column is always readonly", () => {
    expect(isReadonly(row({ hasChildren: false }), "status")).toBe(true);
    expect(isReadonly(row({ hasChildren: true }), "status")).toBe(true);
  });

  it("cellText for status uses default statuses when none passed", () => {
    expect(cellText(row({ progress: 0 }), "status")).toBe("未着手");
    expect(cellText(row({ progress: 50 }), "status")).toBe("実施中");
    expect(cellText(row({ progress: 100 }), "status")).toBe("完了");
  });

  it("cellText for status uses custom statuses when passed", () => {
    const custom = [
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ];
    expect(cellText(row({ progress: 50 }), "status", custom)).toBe("Todo");
    expect(cellText(row({ progress: 100 }), "status", custom)).toBe("Done");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- columns.test.ts`
Expected: FAIL — `isReadonly` returns `false` for `"status"` (not in the readonly branch yet), and TypeScript will also flag `"status"` as not assignable to `ColKey`.

- [ ] **Step 3: Implement the column changes**

Edit `src/components/grid/columns.ts` to match:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- columns.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/grid/columns.ts src/components/grid/columns.test.ts
git commit -m "feat: add read-only status column to grid column definitions"
```

---

### Task 3: TaskGridでステータス列を表示

**Files:**
- Modify: `src/components/grid/TaskGrid.tsx:233` (display branch inside the cell render)
- Test: `src/components/grid/TaskGrid.test.tsx`

**Interfaces:**
- Consumes: `cellText(row, colKey, statuses?)` from Task 2 (optional 3rd param already backward compatible; this task is the first caller to pass it)

- [ ] **Step 1: Write the failing test**

Add to `src/components/grid/TaskGrid.test.tsx`, after the `commitCellEdit` describe block (end of file):

```ts
describe("TaskGrid status column", () => {
  it("shows computed status based on progress (default statuses)", () => {
    const { container } = render(<TaskGrid />);
    // #, 名前, 開始日, 終了日, 日数, 進捗%, ステータス → 7列目
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(7)")!;
    expect(cell.textContent).toBe("実施中"); // task "a" progress=40
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- TaskGrid.test.tsx`
Expected: FAIL — cell text is empty string (`cellText` receives no `statuses` argument at the call site, but since `progress` column at index 4 vs `status` at index 5 must exist first — actually re-check: at this point the test fails because `td:nth-child(7)` currently holds the *assignee* column, whose text is `""` for task "a", not `"実施中"`.

- [ ] **Step 3: Wire `project.statuses` into the display cell**

In `src/components/grid/TaskGrid.tsx`, find the cell render's plain-text branch:

```tsx
                    ) : (
                      cellText(row, c.key)
                    )}
```

Replace with:

```tsx
                    ) : (
                      cellText(row, c.key, project?.statuses)
                    )}
```

(`project` is already defined earlier in the component via `const project = projects.find((p) => p.id === currentProjectId);`.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- TaskGrid.test.tsx`
Expected: PASS (all TaskGrid tests, including the new one)

- [ ] **Step 5: Commit**

```bash
git add src/components/grid/TaskGrid.tsx src/components/grid/TaskGrid.test.tsx
git commit -m "feat: display derived status in the task grid"
```

---

### Task 4: ストアに `updateProjectStatuses` を追加

**Files:**
- Modify: `src/store/useStore.ts`
- Test: `src/store/useStore.test.ts`

**Interfaces:**
- Produces: `updateProjectStatuses(projectId: string, statuses: StatusRule[]): Promise<void>` on the `GanttState` store

- [ ] **Step 1: Write the failing test**

Add to `src/store/useStore.test.ts`, inside the `describe("useStore", ...)` block (after the last `it`):

```ts
  it("updateProjectStatuses persists custom statuses", async () => {
    await useStore.getState().init();
    const pid = useStore.getState().currentProjectId!;
    await useStore.getState().updateProjectStatuses(pid, [
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
    const p = useStore.getState().projects.find((x) => x.id === pid)!;
    expect(p.statuses).toEqual([
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
    const saved = await db.projects.get(pid);
    expect(saved!.statuses).toEqual([
      { threshold: 0, label: "Todo" },
      { threshold: 100, label: "Done" },
    ]);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- useStore.test.ts`
Expected: FAIL with "updateProjectStatuses is not a function"

- [ ] **Step 3: Implement the store method**

In `src/store/useStore.ts`, add `StatusRule` to the type import at the top:

```ts
import type { Project, Task, StatusRule } from "../types";
```

Add the method to the `GanttState` interface (after `removeProject`):

```ts
  removeProject(id: string): Promise<void>;
  updateProjectStatuses(projectId: string, statuses: StatusRule[]): Promise<void>;
```

Add the implementation inside the store object (after `removeProject`'s implementation, before `applyTasks`):

```ts
    async updateProjectStatuses(projectId: string, statuses: StatusRule[]) {
      const projects = get().projects;
      const p = projects.find((x) => x.id === projectId);
      if (!p) return;
      const updated: Project = { ...p, statuses, updatedAt: new Date().toISOString() };
      await repo.saveProject(updated);
      set({ projects: projects.map((x) => (x.id === projectId ? updated : x)) });
    },
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- useStore.test.ts`
Expected: PASS (all useStore tests, including the new one)

- [ ] **Step 5: Commit**

```bash
git add src/store/useStore.ts src/store/useStore.test.ts
git commit -m "feat: add store method to persist per-project status rules"
```

---

### Task 5: ステータス設定パネル (`StatusSettingsPanel`)

**Files:**
- Create: `src/components/StatusSettingsPanel.tsx`
- Test: `src/components/StatusSettingsPanel.test.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `DEFAULT_STATUSES` from `src/logic/status.ts` (Task 1)
- Consumes: `useStore` state `projects`, `currentProjectId`, and action `updateProjectStatuses` (Task 4)
- Produces: `export function StatusSettingsPanel(): JSX.Element | null` — no props, reads current project from the store

- [ ] **Step 1: Write the failing test**

Create `src/components/StatusSettingsPanel.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { StatusSettingsPanel } from "./StatusSettingsPanel";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: "2026-07-01", endDate: "2026-08-31", createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("StatusSettingsPanel", () => {
  it("shows default statuses when project has none configured", () => {
    render(<StatusSettingsPanel />);
    expect(screen.getByDisplayValue("未着手")).toBeInTheDocument();
    expect(screen.getByDisplayValue("実施中")).toBeInTheDocument();
    expect(screen.getByDisplayValue("完了")).toBeInTheDocument();
  });

  it("adds a row", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getByRole("button", { name: "+ 追加" }));
    expect(screen.getAllByRole("textbox")).toHaveLength(4);
  });

  it("removes a row", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getAllByRole("button", { name: "削除" })[0]);
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
  });

  it("rejects duplicate thresholds on save", async () => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<StatusSettingsPanel />);
    const thresholdInputs = screen.getAllByRole("spinbutton");
    await userEvent.clear(thresholdInputs[1]);
    await userEvent.type(thresholdInputs[1], "0"); // 1行目(threshold=0)と重複させる
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(window.alert).toHaveBeenCalledWith("閾値が重複しています");
    expect(useStore.getState().projects[0].statuses).toBeUndefined();
  });

  it("rejects empty label on save", async () => {
    vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<StatusSettingsPanel />);
    const labelInputs = screen.getAllByRole("textbox");
    await userEvent.clear(labelInputs[0]);
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(window.alert).toHaveBeenCalledWith("名前を入力してください");
  });

  it("saves statuses sorted by threshold even when added out of order", async () => {
    render(<StatusSettingsPanel />);
    await userEvent.click(screen.getByRole("button", { name: "+ 追加" }));
    const thresholdInputs = screen.getAllByRole("spinbutton");
    const labelInputs = screen.getAllByRole("textbox");
    const newIndex = thresholdInputs.length - 1;
    await userEvent.clear(thresholdInputs[newIndex]);
    await userEvent.type(thresholdInputs[newIndex], "50");
    await userEvent.type(labelInputs[newIndex], "新ステータス");
    await userEvent.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => {
      expect(useStore.getState().projects[0].statuses).toEqual([
        { threshold: 0, label: "未着手" },
        { threshold: 1, label: "実施中" },
        { threshold: 50, label: "新ステータス" },
        { threshold: 100, label: "完了" },
      ]);
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- StatusSettingsPanel.test.tsx`
Expected: FAIL with "Failed to resolve import "./StatusSettingsPanel""

- [ ] **Step 3: Implement `StatusSettingsPanel.tsx`**

Create `src/components/StatusSettingsPanel.tsx`:

```tsx
import { useState } from "react";
import { useStore } from "../store/useStore";
import { DEFAULT_STATUSES } from "../logic/status";
import type { StatusRule } from "../types";

export function StatusSettingsPanel() {
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const updateProjectStatuses = useStore((s) => s.updateProjectStatuses);
  const project = projects.find((p) => p.id === currentProjectId);

  const [rows, setRows] = useState<StatusRule[]>(() => project?.statuses ?? DEFAULT_STATUSES);

  if (!project) return null;

  const setThreshold = (i: number, value: string) => {
    setRows(rows.map((r, ri) => (ri === i ? { ...r, threshold: Number(value) } : r)));
  };
  const setLabel = (i: number, value: string) => {
    setRows(rows.map((r, ri) => (ri === i ? { ...r, label: value } : r)));
  };
  const removeRow = (i: number) => {
    setRows(rows.filter((_, ri) => ri !== i));
  };
  const addRow = () => {
    setRows([...rows, { threshold: 0, label: "" }]);
  };

  const save = () => {
    for (const r of rows) {
      if (!Number.isInteger(r.threshold) || r.threshold < 0 || r.threshold > 100) {
        window.alert("閾値は0〜100の整数で入力してください");
        return;
      }
    }
    for (const r of rows) {
      if (r.label.trim() === "") {
        window.alert("名前を入力してください");
        return;
      }
    }
    const thresholds = rows.map((r) => r.threshold);
    if (new Set(thresholds).size !== thresholds.length) {
      window.alert("閾値が重複しています");
      return;
    }
    const sorted = [...rows].sort((a, b) => a.threshold - b.threshold);
    void updateProjectStatuses(project.id, sorted);
  };

  return (
    <div className="status-settings">
      <table>
        <thead>
          <tr>
            <th>閾値%</th>
            <th>名前</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>
                <input
                  type="number"
                  value={r.threshold}
                  onChange={(e) => setThreshold(i, e.target.value)}
                />
              </td>
              <td>
                <input type="text" value={r.label} onChange={(e) => setLabel(i, e.target.value)} />
              </td>
              <td>
                <button aria-label="削除" onClick={() => removeRow(i)}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={addRow}>+ 追加</button>
      <div className="settings-actions">
        <button onClick={save}>保存</button>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Add styles**

Append to `src/styles.css`:

```css
/* ---- status settings ---- */
.status-settings table { border-collapse: collapse; width: 100%; }
.status-settings th, .status-settings td { padding: 4px 6px; text-align: left; }
.status-settings input[type="number"] { width: 60px; }
.status-settings input[type="text"] { width: 140px; }
.settings-actions { margin-top: 12px; display: flex; justify-content: flex-end; gap: 8px; }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- StatusSettingsPanel.test.tsx`
Expected: PASS (6 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/StatusSettingsPanel.tsx src/components/StatusSettingsPanel.test.tsx src/styles.css
git commit -m "feat: add status settings panel for editing threshold rules"
```

---

### Task 6: 設定モーダル (`SettingsModal`, サイドバー方式)

**Files:**
- Create: `src/components/SettingsModal.tsx`
- Test: `src/components/SettingsModal.test.tsx`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `StatusSettingsPanel` from Task 5
- Produces: `export function SettingsModal({ onClose }: { onClose(): void }): JSX.Element`

- [ ] **Step 1: Write the failing test**

Create `src/components/SettingsModal.test.tsx`:

```tsx
import "fake-indexeddb/auto";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../db/db";
import { useStore } from "../store/useStore";
import { SettingsModal } from "./SettingsModal";

beforeEach(async () => {
  await db.projects.clear();
  await db.tasks.clear();
  useStore.setState({
    projects: [
      { id: "p1", name: "P", startDate: "2026-07-01", endDate: "2026-08-31", createdAt: "", updatedAt: "" },
    ],
    currentProjectId: "p1",
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],
  });
});

describe("SettingsModal", () => {
  it("shows the status category selected by default with its panel", () => {
    render(<SettingsModal onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "ステータス" })).toHaveClass("active");
    expect(screen.getByDisplayValue("未着手")).toBeInTheDocument();
  });

  it("calls onClose when the close button is clicked", async () => {
    const onClose = vi.fn();
    render(<SettingsModal onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "閉じる" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("calls onClose when clicking the overlay outside the modal", async () => {
    const onClose = vi.fn();
    const { container } = render(<SettingsModal onClose={onClose} />);
    await userEvent.click(container.querySelector(".modal-overlay")!);
    expect(onClose).toHaveBeenCalled();
  });

  it("does not close when clicking inside the modal body", async () => {
    const onClose = vi.fn();
    render(<SettingsModal onClose={onClose} />);
    await userEvent.click(screen.getByRole("heading", { name: "設定" }));
    expect(onClose).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- SettingsModal.test.tsx`
Expected: FAIL with "Failed to resolve import "./SettingsModal""

- [ ] **Step 3: Implement `SettingsModal.tsx`**

Create `src/components/SettingsModal.tsx`:

```tsx
import { useState } from "react";
import { StatusSettingsPanel } from "./StatusSettingsPanel";

interface Props {
  onClose(): void;
}

type CategoryKey = "status";

const CATEGORIES: { key: CategoryKey; label: string }[] = [{ key: "status", label: "ステータス" }];

export function SettingsModal({ onClose }: Props) {
  const [active, setActive] = useState<CategoryKey>("status");

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>設定</h2>
          <button className="modal-close" aria-label="閉じる" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="settings-body">
          <div className="settings-sidebar">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                className={c.key === active ? "active" : ""}
                onClick={() => setActive(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="settings-detail">{active === "status" && <StatusSettingsPanel />}</div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Add styles**

Append to `src/styles.css`:

```css
/* ---- settings modal ---- */
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; z-index: 20; }
.modal { background: #fff; border-radius: 4px; box-shadow: 0 4px 16px rgba(0,0,0,.25); min-width: 480px; max-width: 640px; }
.modal-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; border-bottom: 1px solid #ddd; }
.modal-header h2 { margin: 0; font-size: 15px; }
.modal-close { border: none; background: none; font-size: 16px; cursor: pointer; padding: 2px 6px; }
.settings-body { display: flex; min-height: 280px; }
.settings-sidebar { width: 140px; border-right: 1px solid #ddd; padding: 8px 0; }
.settings-sidebar button { display: block; width: 100%; text-align: left; border: none; background: none; padding: 8px 14px; font: inherit; cursor: pointer; }
.settings-sidebar button.active { background: #e8f0fe; font-weight: bold; }
.settings-detail { flex: 1; padding: 14px; }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -- SettingsModal.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/SettingsModal.tsx src/components/SettingsModal.test.tsx src/styles.css
git commit -m "feat: add settings modal with sidebar category navigation"
```

---

### Task 7: AppHeaderに「設定」ボタンを追加

**Files:**
- Modify: `src/components/AppHeader.tsx`
- Test: `src/components/AppHeader.test.tsx`

**Interfaces:**
- Consumes: `SettingsModal` from Task 6

- [ ] **Step 1: Write the failing test**

Add to `src/components/AppHeader.test.tsx`, inside the `describe("AppHeader", ...)` block (after the last `it`):

```ts
  it("opens the settings modal and shows the status category", async () => {
    render(<AppHeader />);
    await userEvent.click(screen.getByRole("button", { name: "設定" }));
    expect(screen.getByRole("heading", { name: "設定" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ステータス" })).toBeInTheDocument();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- AppHeader.test.tsx`
Expected: FAIL — no button named "設定" exists yet

- [ ] **Step 3: Wire the button and modal into `AppHeader.tsx`**

Replace the full contents of `src/components/AppHeader.tsx`:

```tsx
import { useRef, useState } from "react";
import { useStore } from "../store/useStore";
import { exportXlsx } from "../excel/exportXlsx";
import { downloadBackup, restoreBackup } from "../backup/backup";
import { SettingsModal } from "./SettingsModal";

export function AppHeader() {
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const saveError = useStore((s) => s.saveError);
  const createProject = useStore((s) => s.createProject);
  const switchProject = useStore((s) => s.switchProject);
  const removeProject = useStore((s) => s.removeProject);
  const tasks = useStore((s) => s.tasks);
  const reloadFromDb = useStore((s) => s.reloadFromDb);
  const fileRef = useRef<HTMLInputElement>(null);
  const [showSettings, setShowSettings] = useState(false);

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

  const onExport = () => {
    const p = projects.find((x) => x.id === currentProjectId);
    if (p) void exportXlsx(p, tasks);
  };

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
      <button onClick={() => setShowSettings(true)}>設定</button>
      <button onClick={onExport}>Excel出力</button>
      <button onClick={() => void downloadBackup()}>バックアップ</button>
      <button onClick={() => fileRef.current?.click()}>復元</button>
      <input ref={fileRef} type="file" accept=".json" hidden onChange={(e) => void onRestore(e)} />
      {saveError && <span className="save-error">⚠ 保存に失敗しています</span>}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </header>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- AppHeader.test.tsx`
Expected: PASS (all AppHeader tests, including the new one)

- [ ] **Step 5: Commit**

```bash
git add src/components/AppHeader.tsx src/components/AppHeader.test.tsx
git commit -m "feat: add settings button to app header"
```

---

### Task 8: Excel出力にステータス列を追加

**Files:**
- Modify: `src/excel/exportXlsx.ts`
- Test: `src/excel/exportXlsx.test.ts`

**Interfaces:**
- Consumes: `statusLabel(progress: number, statuses?: StatusRule[]): string` from `src/logic/status.ts` (Task 1)

- [ ] **Step 1: Update the test file with new column positions**

Replace the full contents of `src/excel/exportXlsx.test.ts`:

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
  T({ id: "b", name: "未定", order: 1 }),
];

describe("buildWorkbook", () => {
  it("writes task list columns", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    expect(ws.getCell("B2").value).toBe("タスク名");
    expect(ws.getCell("G2").value).toBe("ステータス");
    expect(ws.getCell("B3").value).toBe("親");
    expect(ws.getCell("B4").value).toBe("  子"); // 半角スペース2個×深さでインデント
    expect(ws.getCell("C4").value).toEqual(new Date(Date.UTC(2026, 6, 20)));
    expect(ws.getCell("C4").numFmt).toBe("yyyy/mm/dd");
    expect(ws.getCell("D4").value).toEqual(new Date(Date.UTC(2026, 6, 23)));
    expect(ws.getCell("D4").numFmt).toBe("yyyy/mm/dd");
    expect(ws.getCell("C3").value).toEqual(new Date(Date.UTC(2026, 6, 20))); // 親は子からロールアップ
    expect(ws.getCell("C5").value).toBe(""); // 日付なし行は空のまま
    expect(ws.getCell("E4").value).toBe(4);
    expect(ws.getCell("F4").value).toBe(50);
    expect(ws.getCell("G4").value).toBe("実施中"); // progress=50, デフォルトのステータス設定
    expect(ws.getCell("H4").value).toBe("山田");
  });

  it("fills gantt cells: progressed=dark, remaining=light", async () => {
    // today=7/21: isDelayed()は経過日数を(start〜today)+1で数えるため
    // 7/22時点だと経過3/4=75%>progress50%で「遅れ」判定になってしまう。
    // ここでは遅れ色ではなく通常色の分岐を検証したいので、オンスケジュール
    // (経過2/4=50%<=progress50%)となる7/21を使う。
    const wb = await buildWorkbook(project, tasks, "2026-07-21");
    const ws = wb.worksheets[0];
    // 子タスク行=4行目。7/20はI列(No,タスク名,開始日,終了日,日数,進捗%,ステータス,担当者の8列の次)。4日×50%=2日分が濃色
    const fillOf = (addr: string) =>
      (ws.getCell(addr).fill as { fgColor?: { argb?: string } })?.fgColor?.argb;
    expect(fillOf("I4")).toBe("FF6D9EEB"); // 7/20 progressed
    expect(fillOf("J4")).toBe("FF6D9EEB"); // 7/21 progressed
    expect(fillOf("K4")).toBe("FFC9DAF8"); // 7/22 remaining
    expect(fillOf("L4")).toBe("FFC9DAF8"); // 7/23 remaining
    expect(fillOf("M4")).toBeUndefined(); // 7/24 outside
  });

  it("uses red fills for delayed task", async () => {
    // 7/25時点でprogress50 → 遅れ
    const wb = await buildWorkbook(project, tasks, "2026-07-25");
    const ws = wb.worksheets[0];
    const fillOf = (addr: string) =>
      (ws.getCell(addr).fill as { fgColor?: { argb?: string } })?.fgColor?.argb;
    expect(fillOf("I4")).toBe("FFE06666");
    expect(fillOf("K4")).toBe("FFF4CCCC");
  });

  it("shades weekend header cells", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    // 7/25(土)はN列
    const fill = ws.getCell("N2").fill as { fgColor?: { argb?: string } };
    expect(fill?.fgColor?.argb).toBe("FFEFEFEF");
  });

  it("freezes panes at I3", async () => {
    const wb = await buildWorkbook(project, tasks, "2026-07-22");
    const ws = wb.worksheets[0];
    expect(ws.views[0]).toMatchObject({ state: "frozen", xSplit: 8, ySplit: 2 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- exportXlsx.test.ts`
Expected: FAIL — cell values/fills are all off by one column vs. the new expectations, and G2/G4 assertions fail since the status column doesn't exist yet

- [ ] **Step 3: Implement the export changes**

Replace the full contents of `src/excel/exportXlsx.ts`:

```ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- exportXlsx.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 5: Run the full test suite**

Run: `npm test`
Expected: PASS — all suites across the project (status, columns, TaskGrid, useStore, StatusSettingsPanel, SettingsModal, AppHeader, exportXlsx, and all pre-existing tests)

- [ ] **Step 6: Commit**

```bash
git add src/excel/exportXlsx.ts src/excel/exportXlsx.test.ts
git commit -m "feat: add status column to xlsx export"
```

---

## Final Verification

- [ ] Run `npm test` — all tests pass
- [ ] Run `npm run build` — type-checks and builds cleanly (`tsc -b && vite build`)
- [ ] Run `npm run lint` — no new lint errors
- [ ] Manually verify in the browser (`npm run dev`): grid shows a ステータス column that updates as 進捗% changes; 設定 button opens the modal; adding/removing/editing status rows and saving updates the grid; Excel export (Excel出力) includes the ステータス column
