export type Priority = 'none' | 'low' | 'medium' | 'high' | 'urgent';

export type CategoryAccentId = 'pistachio' | 'cherry' | 'cyan' | 'sage' | 'amber' | 'slate';

export type CategoryIconId =
  | 'grid'
  | 'spark'
  | 'cube'
  | 'frame'
  | 'bolt'
  | 'leaf'
  | 'disc'
  | 'flag'
  | 'star'
  | 'code';

export type FilterMode = 'all' | 'today' | 'scheduled' | 'projects' | 'high';

export type ThemeMode = 'dark' | 'light';

export interface Category {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  accent: CategoryAccentId;
  icon: CategoryIconId;
  collapsed: boolean;
  createdAt: string;
}

export interface Todo {
  id: string;
  title: string;
  completed: boolean;
  categoryId: string | null; // null === Today / uncategorized
  order: number;
  priority: Priority;
  dueDate: string | null; // YYYY-MM-DD
  createdAt: string;
  completedAt: string | null;
}

export interface WorkspaceState {
  categories: Category[];
  todos: Todo[];
  theme: ThemeMode;
  showCompleted: boolean;
  todayCollapsed: boolean;
}

export type DropPosition = 'before' | 'inside' | 'after';

export type DragPayload =
  | { type: 'todo'; id: string }
  | { type: 'category'; id: string };

export interface UndoEntry {
  label: string;
  categories: Category[];
  todos: Todo[];
}

export interface CategoryFlatOption {
  id: string;
  name: string;
  depth: number;
  path: string;
  accent: CategoryAccentId;
  icon: CategoryIconId;
}

export interface TodoCountSummary {
  open: number;
  total: number;
  directOpen: number;
  directTotal: number;
}
