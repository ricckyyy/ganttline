import { db } from "./db";
import type { Project, Task } from "../types";

export async function loadProjects(): Promise<Project[]> {
  const all = await db.projects.toArray();
  return all.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function loadTasks(projectId: string): Promise<Task[]> {
  return db.tasks.where("projectId").equals(projectId).toArray();
}

export async function saveProject(p: Project): Promise<void> {
  await db.projects.put(p);
}

export async function deleteProject(id: string): Promise<void> {
  await db.transaction("rw", db.projects, db.tasks, async () => {
    await db.projects.delete(id);
    await db.tasks.where("projectId").equals(id).delete();
  });
}

export async function saveTasks(projectId: string, tasks: Task[]): Promise<void> {
  await db.transaction("rw", db.tasks, async () => {
    const existing = (await db.tasks.where("projectId").equals(projectId).primaryKeys()) as string[];
    const keep = new Set(tasks.map((t) => t.id));
    await db.tasks.bulkDelete(existing.filter((k) => !keep.has(k)));
    await db.tasks.bulkPut(tasks);
  });
}

export async function exportAll(): Promise<{ projects: Project[]; tasks: Task[] }> {
  return { projects: await db.projects.toArray(), tasks: await db.tasks.toArray() };
}

export async function importAll(data: { projects: Project[]; tasks: Task[] }): Promise<void> {
  await db.transaction("rw", db.projects, db.tasks, async () => {
    await db.projects.clear();
    await db.tasks.clear();
    await db.projects.bulkPut(data.projects);
    await db.tasks.bulkPut(data.tasks);
  });
}
