import { create } from "zustand";
import type { Project, Task, StatusRule } from "../types";
import * as repo from "../db/repo";
import { makeTask } from "../logic/tree";
import { todayStr, addDays } from "../logic/dates";
import { createSampleData } from "../sample/sampleProject";

export const SAVE_DEBOUNCE_MS = 300;
const UNDO_LIMIT = 100;

export interface Cell {
  row: number;
  col: number;
}

interface GanttState {
  projects: Project[];
  currentProjectId: string | null;
  tasks: Task[];
  selection: Cell | null;
  editing: { initialText?: string } | null;
  saveError: boolean;
  undoStack: Task[][];
  redoStack: Task[][];
  init(): Promise<void>;
  createProject(name: string): Promise<void>;
  switchProject(id: string): Promise<void>;
  removeProject(id: string): Promise<void>;
  updateProjectStatuses(projectId: string, statuses: StatusRule[]): Promise<void>;
  applyTasks(next: Task[]): void;
  updateTask(id: string, patch: Partial<Task>): void;
  undo(): void;
  redo(): void;
  setSelection(cell: Cell | null): void;
  startEditing(initialText?: string): void;
  stopEditing(): void;
  reloadFromDb(): Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let pendingSave: { projectId: string; tasks: Task[] } | null = null;

async function flushPendingSave(setSaveError: (v: boolean) => void): Promise<void> {
  clearTimeout(saveTimer);
  const p = pendingSave;
  pendingSave = null;
  if (!p) return;
  try {
    await repo.saveTasks(p.projectId, p.tasks);
    setSaveError(false);
  } catch {
    setSaveError(true);
  }
}

function newProject(name: string): Project {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name,
    startDate: todayStr(),
    endDate: addDays(todayStr(), 59),
    createdAt: now,
    updatedAt: now,
  };
}

export const useStore = create<GanttState>((set, get) => {
  function persist(projectId: string, tasks: Task[]) {
    pendingSave = { projectId, tasks };
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      flushPendingSave((v) => set({ saveError: v }));
    }, SAVE_DEBOUNCE_MS);
  }

  return {
    projects: [],
    currentProjectId: null,
    tasks: [],
    selection: null,
    editing: null,
    saveError: false,
    undoStack: [],
    redoStack: [],

    async init() {
      let projects = await repo.loadProjects();
      if (projects.length === 0) {
        const { project, tasks: sampleTasks } = createSampleData();
        await repo.saveProject(project);
        await repo.saveTasks(project.id, sampleTasks);
        projects = [project];
      }
      const current = projects[0];
      let tasks = await repo.loadTasks(current.id);
      if (tasks.length === 0) tasks = [makeTask(current.id, null)];
      set({ projects, currentProjectId: current.id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 } });
    },

    async createProject(name: string) {
      await flushPendingSave((v) => set({ saveError: v }));
      const p = newProject(name);
      await repo.saveProject(p);
      const tasks = [makeTask(p.id, null)];
      await repo.saveTasks(p.id, tasks);
      set({ projects: [...get().projects, p], currentProjectId: p.id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 } });
    },

    async switchProject(id: string) {
      await flushPendingSave((v) => set({ saveError: v }));
      let tasks = await repo.loadTasks(id);
      if (tasks.length === 0) tasks = [makeTask(id, null)];
      set({ currentProjectId: id, tasks, undoStack: [], redoStack: [], selection: { row: 0, col: 0 }, editing: null });
    },

    async removeProject(id: string) {
      if (pendingSave?.projectId === id) {
        clearTimeout(saveTimer);
        pendingSave = null;
      } else {
        await flushPendingSave((v) => set({ saveError: v }));
      }
      await repo.deleteProject(id);
      const projects = get().projects.filter((p) => p.id !== id);
      if (projects.length === 0) {
        set({ projects: [] });
        await get().init();
        return;
      }
      set({ projects });
      if (get().currentProjectId === id) await get().switchProject(projects[0].id);
    },

    async updateProjectStatuses(projectId: string, statuses: StatusRule[]) {
      const projects = get().projects;
      const p = projects.find((x) => x.id === projectId);
      if (!p) return;
      const updated: Project = { ...p, statuses, updatedAt: new Date().toISOString() };
      await repo.saveProject(updated);
      set({ projects: projects.map((x) => (x.id === projectId ? updated : x)) });
    },

    applyTasks(next: Task[]) {
      const { tasks, undoStack, currentProjectId } = get();
      if (!currentProjectId) return;
      const ensured = next.length === 0 ? [makeTask(currentProjectId, null)] : next;
      set({
        tasks: ensured,
        undoStack: [...undoStack.slice(-UNDO_LIMIT + 1), tasks],
        redoStack: [],
      });
      persist(currentProjectId, ensured);
    },

    updateTask(id: string, patch: Partial<Task>) {
      get().applyTasks(get().tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },

    undo() {
      const { undoStack, redoStack, tasks, currentProjectId } = get();
      const prev = undoStack[undoStack.length - 1];
      if (!prev || !currentProjectId) return;
      set({ tasks: prev, undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, tasks] });
      persist(currentProjectId, prev);
    },

    redo() {
      const { undoStack, redoStack, tasks, currentProjectId } = get();
      const next = redoStack[redoStack.length - 1];
      if (!next || !currentProjectId) return;
      set({ tasks: next, redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, tasks] });
      persist(currentProjectId, next);
    },

    setSelection(cell) {
      set({ selection: cell });
    },
    startEditing(initialText) {
      set({ editing: { initialText } });
    },
    stopEditing() {
      set({ editing: null });
    },

    async reloadFromDb() {
      const projects = await repo.loadProjects();
      set({ projects, currentProjectId: null, tasks: [] });
      if (projects.length > 0) await get().switchProject(projects[0].id);
      else await get().init();
    },
  };
});
