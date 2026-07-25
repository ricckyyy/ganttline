# ステータス列 設計ドキュメント

日付: 2026-07-25
ステータス: 承認済み

## 概要

グリッドに「ステータス」列を追加する。ステータスはタスクに保存せず、進捗%とプロジェクトごとの閾値設定から自動的に導出する読み取り専用の値とする。閾値と名前はプロジェクトごとに設定でき、ユーザーが段階数を自由に増減できる。

## 要件

- ステータスは進捗%から自動計算される派生値。手動での個別上書きはできない
- 閾値・ステータス名はプロジェクトごとに設定可能。デフォルトは以下の3段階:
  - 0% → 未着手
  - 1% → 実施中
  - 100% → 完了
- 判定ルール: タスクの進捗%以下の閾値のうち最大のものに対応するステータス名を採用する(閾値は昇順に並べ、progress >= threshold を満たす最大の threshold を選ぶ)
- 設定UIから段階の追加・削除・閾値/名前の編集ができる
- 親タスクの進捗は既存の集計ロジック(子から加重平均)をそのまま使い、その値にステータス判定ルールを適用する
- Excel出力にもステータス列を含める

### スコープ外(YAGNI)

- 手動でのステータス上書き(進捗と無関係な状態、例:「保留」「レビュー中」)
- タスクごとに異なるステータス設定
- ステータスごとの色分け・グリッド強調表示(将来検討。今回はテキスト表示のみ)
- ステータス設定のプロジェクト間コピー

## データモデル

`Project` に省略可能フィールドを追加する:

```ts
export interface StatusRule {
  threshold: number; // 0-100
  label: string;
}

export interface Project {
  // ...既存フィールド
  statuses?: StatusRule[];
}
```

- `statuses` が未設定(既存プロジェクト・復元したバックアップ)の場合は、表示側でデフォルト3段階を使う
- Dexieのスキーマ変更は不要(既存の `projects` テーブルにフィールドを追加するだけ)
- 保存時、閾値は昇順に整列してから永続化する

## ロジック

`src/logic/status.ts` を新設:

```ts
export const DEFAULT_STATUSES: StatusRule[] = [
  { threshold: 0, label: "未着手" },
  { threshold: 1, label: "実施中" },
  { threshold: 100, label: "完了" },
];

export function statusLabel(progress: number, statuses: StatusRule[] | undefined): string
```

- `statuses` が空/未設定なら `DEFAULT_STATUSES` を使う
- 該当する閾値がない場合(例: 閾値設定が空配列)は空文字を返す
- ユニットテストで境界値(0%, 1%, 49%, 50%, 99%, 100%)を確認

## グリッド (`src/components/grid`)

- `columns.ts` の `COLUMNS` に `progress` の直後で `status` を追加(`label: "ステータス"`)
- `isReadonly` で `status` は常に `true` を返す(親・子問わず編集不可)
- `cellText` で `statusLabel(row.progress, project.statuses)` を返す
  - `RowView` は現状プロジェクトを持たないため、`cellText`/`isReadonly` の呼び出し元(`TaskGrid.tsx`)で現在のプロジェクトの `statuses` を渡せるようシグネチャを調整する
- `commitCellEdit` は `status` を扱わない(読み取り専用のため編集コミット自体が発生しない)

## 設定UI

今後カテゴリが増えることを見越し、共通の「設定」モーダルの中にカテゴリごとの詳細画面を持つ構造にする。ナビゲーションはサイドバー方式(左にカテゴリ一覧、右に選択中カテゴリの詳細を常時表示)を採用する。ドリルダウン方式(一覧→詳細へ画面遷移)も検討したが、クリックしなくても「ステータス」でどんな設定ができるかがすぐ分かる点でサイドバー方式を優先した。

- `AppHeader.tsx` に「設定」ボタンを追加
- クリックで新規コンポーネント `SettingsModal.tsx` を開く
  - 左ペイン: カテゴリ一覧(現時点では「ステータス」のみ)。選択中カテゴリをハイライト表示
  - 右ペイン: 選択中カテゴリの詳細コンポーネントを表示。「ステータス」選択時は `StatusSettingsPanel.tsx` を描画
  - カテゴリ一覧は配列で管理し、将来のカテゴリ追加は配列へのエントリ追加のみで済む構造にする
- `StatusSettingsPanel.tsx`(ステータスカテゴリの詳細画面)
  - 現在のプロジェクトの `statuses`(未設定ならデフォルト)を表形式で編集: 閾値(数値入力) / 名前(テキスト入力) / 削除ボタン
  - 「+ 追加」ボタンで行を追加(初期値は空の閾値・名前)
  - 保存時バリデーション:
    - 閾値は0-100の整数、重複不可 → 違反時はアラートで保存を中断
    - 名前は空文字不可 → 同上
  - 保存で閾値昇順に整列し、ストア経由でプロジェクトを更新・永続化
- モーダルを閉じる(×ボタン)と未保存の変更は破棄される

## ストア (`src/store/useStore.ts`)

- `updateProjectStatuses(projectId: string, statuses: StatusRule[]): Promise<void>` を追加
  - `repo.saveProject` で永続化し、`projects` 配列内の該当プロジェクトを更新

## Excel出力 (`src/excel/exportXlsx.ts`)

- ヘッダー配列に「進捗%」の直後へ「ステータス」を追加
- 各行のセルに `statusLabel(row.progress, project.statuses)` を出力
- `DATE_COL0` を1列後ろへ(8→9)にずらし、以降の列インデックス計算をそれに合わせる
- 列幅は他のテキスト列(担当者など)と同程度(幅8-10)を設定

## テスト方針

- `src/logic/status.test.ts`: `statusLabel` の境界値・デフォルト適用・空配列時の挙動
- `src/components/grid/columns.test.ts`(既存があれば追記): `status` 列の `cellText`/`isReadonly`
- `src/excel/exportXlsx.test.ts`: ステータス列がヘッダー・データ行に出力されること、日付列の位置ずれがないこと
- `StatusSettingsPanel` のコンポーネントテスト: 追加/削除/バリデーションエラー/保存時の整列
- `SettingsModal` のコンポーネントテスト: カテゴリ切替で表示される詳細パネルが変わること(カテゴリが1つの現時点では簡易テストで可)
