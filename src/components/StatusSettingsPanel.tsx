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
