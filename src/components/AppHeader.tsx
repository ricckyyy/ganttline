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
