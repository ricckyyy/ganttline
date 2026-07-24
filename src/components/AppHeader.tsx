import { useStore } from "../store/useStore";
import { exportXlsx } from "../excel/exportXlsx";

export function AppHeader() {
  const projects = useStore((s) => s.projects);
  const currentProjectId = useStore((s) => s.currentProjectId);
  const saveError = useStore((s) => s.saveError);
  const createProject = useStore((s) => s.createProject);
  const switchProject = useStore((s) => s.switchProject);
  const removeProject = useStore((s) => s.removeProject);
  const tasks = useStore((s) => s.tasks);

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
      <button onClick={onExport}>Excel出力</button>
      <button disabled title="後続タスクで実装">バックアップ</button>
      <button disabled title="後続タスクで実装">復元</button>
      {saveError && <span className="save-error">⚠ 保存に失敗しています</span>}
    </header>
  );
}
