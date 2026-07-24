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
