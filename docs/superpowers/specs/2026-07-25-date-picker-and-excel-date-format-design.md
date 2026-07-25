# 日付カレンダーピッカー & Excel日付形式出力 設計

日付: 2026-07-25

## 目的

1. グリッドの開始日・終了日セルをカレンダーUIで入力できるようにする。
2. Excel出力時に開始日・終了日を文字列ではなくExcelの日付型セルとして出力する。

## 機能1: 日付セルのカレンダーピッカー

### 方式

ブラウザ標準の `<input type="date">` を使う。追加ライブラリなし。

### コンポーネント

- `src/components/grid/GridCell.tsx` に `DateCellEditor` を追加。
  - props: `value: string`(YYYY-MM-DD または空)、`onCommit(text, move)`、`onCancel()` — `CellEditor` と同一インターフェース。
  - マウント時に focus し、`showPicker()` を呼んでカレンダーを即表示。`showPicker` が未対応・例外の場合は通常の日付入力として動作(フォールバック)。
  - キー操作: Enter = 確定して下へ、Tab = 確定して右へ、Escape = キャンセル。カレンダーから日付を選択(change イベント + ピッカーが閉じた blur)でも確定。
  - 値は `YYYY-MM-DD` そのままなので既存の `commitCellEdit` パスを変更なしで通す。

### TaskGrid の変更

- 編集中の列が `startDate` / `endDate` かつ `initialText` が無い場合は `DateCellEditor` を表示。
- 文字キー入力で編集開始した場合(`initialText` あり)は従来の `CellEditor` を使う。`7/25` 等の柔軟なテキスト入力は維持。
- 選択済みの日付セルをもう一度クリックしたときも編集開始する(読み取り専用セルを除く)。

### 対象外

- 自作カレンダーUI(見た目はOS標準に委ねる)
- 日付以外の列の編集動作変更

## 機能2: Excel出力の日付形式

### 変更箇所

`src/excel/exportXlsx.ts` のタスク行出力(C列・D列)。

- 現状: `ws.getCell(r, 3).value = row.start ?? ""`(文字列)。
- 変更後: 日付がある場合は `new Date(Date.UTC(y, m - 1, d))` を値に設定し、`numFmt = "yyyy/mm/dd"` を設定。UTCで生成することでタイムゾーンによる日付ずれを防ぐ。日付が無い場合は空のまま。

### 効果

Excel側で日付型セルになり、並べ替え・数式・表示形式の変更が可能になる。

## テスト

- `DateCellEditor`: 値の初期表示、Enter/Escape/change時のコミット・キャンセル動作。
- `TaskGrid`: 日付セル編集時に `input[type=date]` が表示されること、文字キー開始時はテキスト入力のままなこと、選択済みセル再クリックで編集開始すること。
- `exportXlsx`: 開始日・終了日セルの値が `Date` 型で正しい日付になり、`numFmt` が `yyyy/mm/dd` であること。

## データ・ストアへの影響

なし。保存形式は `YYYY-MM-DD` 文字列のまま。
