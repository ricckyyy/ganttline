# 日付カレンダーピッカー & Excel日付形式出力 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** グリッドの開始日・終了日セルをブラウザ標準カレンダーで入力可能にし、Excel出力の日付を日付型セル(yyyy/mm/dd)にする。

**Architecture:** 既存の `CellEditor` と同一インターフェースの `DateCellEditor`(`<input type="date">`)を追加し、`TaskGrid` が日付列の編集時に切り替える。Excel出力は `exportXlsx.ts` のC/D列を文字列から `Date`(UTC)+ `numFmt` に変更。ストア・保存形式(`YYYY-MM-DD` 文字列)は変更しない。

**Tech Stack:** React 19 + TypeScript + Zustand + ExcelJS + Vitest + Testing Library。テストは `npm test`(vitest run、jsdom環境)。

## Global Constraints

- 日付の内部表現は常に `"YYYY-MM-DD"` 文字列(spec: データ・ストアへの影響なし)
- 追加ライブラリ禁止(ブラウザ標準 `<input type="date">` を使用)
- `showPicker()` 未対応環境(jsdom含む)で例外を出さないこと
- 文字キーで編集開始した場合(`editing.initialText` あり)は従来のテキスト入力を維持
- コミットメッセージ末尾: `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>` と `Claude-Session: https://claude.ai/code/session_01PPvdKnXPuCUt5psCB4eY9g`

---

### Task 1: DateCellEditor コンポーネント

**Files:**
- Modify: `src/components/grid/GridCell.tsx`(`DateCellEditor` を追加)
- Test: `src/components/grid/GridCell.test.tsx`(新規)

**Interfaces:**
- Consumes: なし
- Produces: `export function DateCellEditor(props: { value: string; onCommit(text: string, move: "down" | "right" | "none"): void; onCancel(): void }): JSX.Element` — `CellEditor` と同じコミット/キャンセル契約。`value` は `"YYYY-MM-DD"` または `""`。

- [ ] **Step 1: 失敗するテストを書く**

`src/components/grid/GridCell.test.tsx` を新規作成:

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { DateCellEditor } from "./GridCell";

function setup(value = "2026-07-21") {
  const onCommit = vi.fn();
  const onCancel = vi.fn();
  const utils = render(<DateCellEditor value={value} onCommit={onCommit} onCancel={onCancel} />);
  const input = utils.container.querySelector('input[type="date"]') as HTMLInputElement;
  return { input, onCommit, onCancel };
}

describe("DateCellEditor", () => {
  it("renders a date input with the initial value", () => {
    const { input } = setup();
    expect(input).not.toBeNull();
    expect(input.value).toBe("2026-07-21");
  });

  it("commits immediately when a date is picked (change event)", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "2026-07-23" } });
    expect(onCommit).toHaveBeenCalledWith("2026-07-23", "none");
  });

  it("commits on Enter with move down", () => {
    const { input, onCommit } = setup();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "down");
  });

  it("commits on Tab with move right", () => {
    const { input, onCommit } = setup();
    fireEvent.keyDown(input, { key: "Tab" });
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "right");
  });

  it("cancels on Escape without committing", () => {
    const { input, onCommit, onCancel } = setup();
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onCancel).toHaveBeenCalled();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("commits current value on blur", () => {
    const { input, onCommit } = setup();
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledWith("2026-07-21", "none");
  });

  it("commits only once (change then blur)", () => {
    const { input, onCommit } = setup();
    fireEvent.change(input, { target: { value: "2026-07-23" } });
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: テストが失敗することを確認**

Run: `npx vitest run src/components/grid/GridCell.test.tsx`
Expected: FAIL — `DateCellEditor` is not exported.

- [ ] **Step 3: 最小実装**

`src/components/grid/GridCell.tsx` の末尾に追加:

```tsx
interface DateProps {
  value: string;
  onCommit(text: string, move: "down" | "right" | "none"): void;
  onCancel(): void;
}

/** 日付セル用エディタ。マウント時にOS標準カレンダーを開き、選択で即確定する。 */
export function DateCellEditor({ value, onCommit, onCancel }: DateProps) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const el = ref.current;
    el?.focus();
    try {
      el?.showPicker?.();
    } catch {
      // showPickerはユーザー操作起点以外や未対応環境で例外になり得る。その場合は通常の日付入力として動く。
    }
  }, []);

  const commit = (text: string, move: "down" | "right" | "none") => {
    if (done.current) return;
    done.current = true;
    onCommit(text, move);
  };

  return (
    <input
      ref={ref}
      type="date"
      defaultValue={value}
      onChange={(e) => commit(e.target.value, "none")}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") commit(e.currentTarget.value, "down");
        else if (e.key === "Tab") {
          e.preventDefault();
          commit(e.currentTarget.value, "right");
        } else if (e.key === "Escape") {
          done.current = true;
          onCancel();
        }
      }}
      onBlur={(e) => commit(e.target.value, "none")}
    />
  );
}
```

注意: jsdomの `HTMLInputElement` に `showPicker` は無いのでオプショナル呼び出し(`?.`)+try/catchが必須。

- [ ] **Step 4: テストが通ることを確認**

Run: `npx vitest run src/components/grid/GridCell.test.tsx`
Expected: PASS (7 tests)

- [ ] **Step 5: コミット**

```bash
git add src/components/grid/GridCell.tsx src/components/grid/GridCell.test.tsx
git commit -m "feat: 日付セル用DateCellEditorを追加(標準カレンダーピッカー)"
```

---

### Task 2: TaskGrid統合 — 日付列でカレンダーエディタを使う

**Files:**
- Modify: `src/components/grid/TaskGrid.tsx`
- Test: `src/components/grid/TaskGrid.test.tsx`(describeブロック追加)

**Interfaces:**
- Consumes: Task 1の `DateCellEditor`(props: `value`, `onCommit`, `onCancel`)。既存の `commit(text, moveDir)` / `stopEditing` / `startEditing(initialText?)` / `isReadonly(row, colKey)`。
- Produces: なし(UI動作のみ)

- [ ] **Step 1: 失敗するテストを書く**

`src/components/grid/TaskGrid.test.tsx` の末尾に追加(既存のimport・beforeEachをそのまま利用。テストデータ: row0=タスクa, col1=startDate="2026-07-21"):

```tsx
describe("TaskGrid date cells", () => {
  const dateInput = (c: HTMLElement) => c.querySelector('input[type="date"]') as HTMLInputElement | null;

  it("shows a date input when editing a date cell via F2", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // col1 = startDate
    fireEvent.keyDown(grid, { key: "F2" });
    expect(dateInput(container)).not.toBeNull();
  });

  it("picking a date commits it to the task", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    fireEvent.keyDown(grid, { key: "F2" });
    fireEvent.change(dateInput(container)!, { target: { value: "2026-07-23" } });
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBe("2026-07-23");
    expect(useStore.getState().editing).toBeNull();
  });

  it("clicking the already-selected date cell starts editing", () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" }); // select startDate cell
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(3)")!; // #列+name列の次=startDate
    fireEvent.click(cell);
    expect(dateInput(container)).not.toBeNull();
  });

  it("keeps text editor when editing starts by typing", async () => {
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    fireEvent.keyDown(grid, { key: "7" });
    expect(dateInput(container)).toBeNull();
    const input = await screen.findByRole("textbox");
    await userEvent.type(input, "/23{Enter}");
    expect(useStore.getState().tasks.find((t) => t.id === "a")!.startDate).toBe("2026-07-23");
  });

  it("does not start editing on re-click of readonly parent date cell", () => {
    act(() => {
      useStore.getState().updateTask("b", { parentId: "a" }); // aを親化 → aの日付はreadonly
    });
    const { container } = render(<TaskGrid />);
    const grid = screen.getByTestId("task-grid");
    fireEvent.keyDown(grid, { key: "ArrowRight" });
    const cell = container.querySelector("tr[data-row='0'] td:nth-child(3)")!;
    fireEvent.click(cell);
    fireEvent.click(cell);
    expect(dateInput(container)).toBeNull();
  });
});
```

- [ ] **Step 2: テストが失敗することを確認**

Run: `npx vitest run src/components/grid/TaskGrid.test.tsx`
Expected: 新規5件のうち "keeps text editor" 以外がFAIL(date inputが存在しない)。既存テストはPASSのまま。

- [ ] **Step 3: 実装**

`src/components/grid/TaskGrid.tsx` を変更。

import に `DateCellEditor` を追加:

```tsx
import { CellEditor, DateCellEditor } from "./GridCell";
```

セル描画部(`COLUMNS.map((c, ci) => {...})` 内)を変更。`readonly` 定義の直後に:

```tsx
const isDateCol = c.key === "startDate" || c.key === "endDate";
```

`<td>` の `onClick` を変更(選択済み日付セルの再クリックで編集開始):

```tsx
onClick={() => {
  if (sel && !editing && isDateCol && !readonly) {
    startEditing();
  } else {
    setSelection({ row: ri, col: ci });
  }
}}
```

エディタ分岐を変更(`sel && editing` の中):

```tsx
{sel && editing ? (
  isDateCol && editing.initialText === undefined ? (
    <DateCellEditor value={cellText(row, c.key)} onCommit={commit} onCancel={stopEditing} />
  ) : (
    <CellEditor
      value={c.key === "name" ? row.task.name : cellText(row, c.key)}
      initialText={editing.initialText}
      onCommit={commit}
      onCancel={stopEditing}
    />
  )
) : /* 以下既存のまま */}
```

- [ ] **Step 4: テストが通ることを確認**

Run: `npx vitest run src/components/grid/TaskGrid.test.tsx`
Expected: PASS(既存含め全件)

- [ ] **Step 5: 全テストとlint**

Run: `npm test && npm run lint`
Expected: 全PASS、lintエラーなし

- [ ] **Step 6: コミット**

```bash
git add src/components/grid/TaskGrid.tsx src/components/grid/TaskGrid.test.tsx
git commit -m "feat: 日付セル編集時にカレンダーピッカーを表示"
```

---

### Task 3: Excel出力を日付型セルにする

**Files:**
- Modify: `src/excel/exportXlsx.ts:74-75`
- Test: `src/excel/exportXlsx.test.ts`

**Interfaces:**
- Consumes: なし(Task 1/2と独立)
- Produces: なし(`buildWorkbook` のシグネチャ不変。C/D列セルの値が `Date` になり `numFmt = "yyyy/mm/dd"` が付く)

- [ ] **Step 1: 失敗するテストを書く**

`src/excel/exportXlsx.test.ts` の既存テスト "writes task list columns" の `C4` 検証を置き換え、日付型の検証を追加:

```ts
// 変更前: expect(ws.getCell("C4").value).toBe("2026-07-20");
// 変更後:
expect(ws.getCell("C4").value).toEqual(new Date(Date.UTC(2026, 6, 20)));
expect(ws.getCell("C4").numFmt).toBe("yyyy/mm/dd");
expect(ws.getCell("D4").value).toEqual(new Date(Date.UTC(2026, 6, 23)));
expect(ws.getCell("D4").numFmt).toBe("yyyy/mm/dd");
expect(ws.getCell("C3").value).toBe(""); // 日付なし行は空のまま
```

- [ ] **Step 2: テストが失敗することを確認**

Run: `npx vitest run src/excel/exportXlsx.test.ts`
Expected: FAIL — C4が文字列 `"2026-07-20"` のため。

- [ ] **Step 3: 実装**

`src/excel/exportXlsx.ts` に変換関数を追加(`fill` 関数の下):

```ts
/** UTC正午ではなくUTC 0時のDateにする。ExcelJSはUTC基準でシリアル値に変換するため、ローカルタイムゾーンでの日付ずれを防ぐ。 */
function excelDate(s: string): Date {
  return new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))));
}
```

タスク行出力(現在の74-75行目)を置き換え:

```ts
// 変更前:
//   ws.getCell(r, 3).value = row.start ?? "";
//   ws.getCell(r, 4).value = row.end ?? "";
// 変更後:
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
```

- [ ] **Step 4: テストが通ることを確認**

Run: `npx vitest run src/excel/exportXlsx.test.ts`
Expected: PASS(全件)

- [ ] **Step 5: 全テストとlint**

Run: `npm test && npm run lint`
Expected: 全PASS、lintエラーなし

- [ ] **Step 6: コミット**

```bash
git add src/excel/exportXlsx.ts src/excel/exportXlsx.test.ts
git commit -m "feat: Excel出力の開始日・終了日を日付型セル(yyyy/mm/dd)で出力"
```
