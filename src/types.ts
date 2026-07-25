export interface Project {
  id: string;
  name: string;
  startDate: string; // カレンダー表示開始日 "YYYY-MM-DD"
  endDate: string;   // カレンダー表示終了日
  createdAt: string;
  updatedAt: string;
  statuses?: StatusRule[];
}

export interface StatusRule {
  threshold: number; // 0-100
  label: string;
}

export interface Task {
  id: string;
  projectId: string;
  parentId: string | null;
  order: number; // 同一親内の表示順
  name: string;
  startDate: string | null;
  endDate: string | null;
  progress: number; // 0-100
  assignee: string;
  note: string;
  collapsed: boolean;
}
