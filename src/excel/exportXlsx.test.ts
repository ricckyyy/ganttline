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
