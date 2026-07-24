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
