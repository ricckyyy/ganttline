import Dexie, { type Table } from "dexie";
import type { Project, Task } from "../types";

export class GanttDB extends Dexie {
  projects!: Table<Project, string>;
  tasks!: Table<Task, string>;

  constructor() {
    super("ganttline");
    this.version(1).stores({
      projects: "id",
      tasks: "id, projectId",
    });
  }
}

export const db = new GanttDB();
