import type {
  Category,
  CategoryFlatOption,
  DropPosition,
  FilterMode,
  Priority,
  Todo,
  TodoCountSummary,
} from '../types';

export const PRIORITY_ORDER: Priority[] = ['none', 'low', 'medium', 'high', 'urgent'];

export const PRIORITY_RANK: Record<Priority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getTodayIso(dt);
}

export type DueBucket = 'none' | 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export function classifyDueDate(dueDate: string | null, todayIso: string): DueBucket {
  if (!dueDate) return 'none';
  if (dueDate < todayIso) return 'overdue';
  if (dueDate === todayIso) return 'today';
  if (dueDate === addDaysIso(todayIso, 1)) return 'tomorrow';
  return 'upcoming';
}

export function formatShortDate(dueDate: string | null, todayIso: string): string {
  if (!dueDate) return '';
  const bucket = classifyDueDate(dueDate, todayIso);
  if (bucket === 'today') return 'Today';
  if (bucket === 'tomorrow') return 'Tomorrow';
  const [y, m, d] = dueDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const currentYear = Number(todayIso.slice(0, 4));
  const label = dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(y !== currentYear ? { year: 'numeric' } : {}),
  });
  return bucket === 'overdue' ? `${label} · late` : label;
}

export interface DateStripItem {
  iso: string;
  dayNum: number;
  weekdayShort: string;
  monthShort: string;
  offsetFromToday: number;
}

export function getDateStripRange(centerIso: string, radius = 6, todayIso = centerIso): DateStripItem[] {
  const [cy, cm, cd] = centerIso.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const items: DateStripItem[] = [];

  for (let delta = -radius; delta <= radius; delta++) {
    const dt = new Date(cy, cm - 1, cd + delta);
    const iso = getTodayIso(dt);
    const dayMs = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
    const offsetFromToday = Math.round((dayMs - todayMs) / 86400000);
    items.push({
      iso,
      dayNum: dt.getDate(),
      weekdayShort: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      monthShort: dt.toLocaleDateString('en-US', { month: 'short' }),
      offsetFromToday,
    });
  }
  return items;
}

export interface CalendarCell {
  iso: string;
  dayNum: number;
  inMonth: boolean;
}

/**
 * Generates a 6x7 Monday-first calendar grid for a given year & 0-indexed month.
 */
export function buildCalendarMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];

  for (let i = 0; i < 42; i++) {
    const dt = new Date(year, monthIndex, 1 - startOffset + i);
    cells.push({
      iso: getTodayIso(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function cyclePriority(current: Priority): Priority {
  const idx = PRIORITY_ORDER.indexOf(current);
  return PRIORITY_ORDER[(idx + 1) % PRIORITY_ORDER.length];
}

export function getChildCategories(categories: Category[], parentId: string | null): Category[] {
  return categories
    .filter((c) => c.parentId === parentId)
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

export function getDescendantIds(categories: Category[], rootId: string): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const cat of categories) {
      if (cat.parentId === current && !descendants.has(cat.id)) {
        descendants.add(cat.id);
        queue.push(cat.id);
      }
    }
  }
  return descendants;
}

export function isDescendant(
  categories: Category[],
  ancestorId: string,
  candidateId: string | null
): boolean {
  if (!candidateId) return false;
  if (ancestorId === candidateId) return true;
  return getDescendantIds(categories, ancestorId).has(candidateId);
}

export function getCategoryPath(categories: Category[], categoryId: string | null): string[] {
  if (!categoryId) return ['Today'];
  const map = new Map(categories.map((c) => [c.id, c]));
  const parts: string[] = [];
  const visited = new Set<string>();
  let curr = map.get(categoryId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    parts.unshift(curr.name);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }
  return parts;
}

export function flattenCategoryTree(categories: Category[]): CategoryFlatOption[] {
  const result: CategoryFlatOption[] = [];
  const walk = (parentId: string | null, depth: number, prefix: string[]) => {
    const children = getChildCategories(categories, parentId);
    for (const child of children) {
      const nextPath = [...prefix, child.name];
      result.push({
        id: child.id,
        name: child.name,
        depth,
        path: nextPath.join(' / '),
        accent: child.accent,
        icon: child.icon,
      });
      walk(child.id, depth + 1, nextPath);
    }
  };
  walk(null, 0, []);
  return result;
}

export function getRecursiveTodoCounts(
  categories: Category[],
  todos: Todo[]
): Map<string, TodoCountSummary> {
  const direct = new Map<string, { open: number; total: number }>();
  for (const cat of categories) {
    direct.set(cat.id, { open: 0, total: 0 });
  }
  for (const todo of todos) {
    if (todo.categoryId && direct.has(todo.categoryId)) {
      const entry = direct.get(todo.categoryId)!;
      entry.total += 1;
      if (!todo.completed) entry.open += 1;
    }
  }

  const childrenMap = new Map<string | null, string[]>();
  for (const cat of categories) {
    const list = childrenMap.get(cat.parentId) ?? [];
    list.push(cat.id);
    childrenMap.set(cat.parentId, list);
  }

  const memo = new Map<string, TodoCountSummary>();
  const compute = (id: string, stack = new Set<string>()): TodoCountSummary => {
    if (memo.has(id)) return memo.get(id)!;
    if (stack.has(id)) return { open: 0, total: 0, directOpen: 0, directTotal: 0 };
    stack.add(id);
    const d = direct.get(id) ?? { open: 0, total: 0 };
    let open = d.open;
    let total = d.total;
    for (const childId of childrenMap.get(id) ?? []) {
      const sub = compute(childId, stack);
      open += sub.open;
      total += sub.total;
    }
    stack.delete(id);
    const summary: TodoCountSummary = {
      open,
      total,
      directOpen: d.open,
      directTotal: d.total,
    };
    memo.set(id, summary);
    return summary;
  };

  for (const cat of categories) {
    compute(cat.id);
  }
  return memo;
}

function normalizeSiblingCategoryOrders(categories: Category[], parentId: string | null): Category[] {
  const siblings = getChildCategories(categories, parentId);
  const orderMap = new Map(siblings.map((c, idx) => [c.id, idx]));
  return categories.map((c) => (orderMap.has(c.id) ? { ...c, order: orderMap.get(c.id)! } : c));
}

function normalizeTodoOrders(todos: Todo[], categoryId: string | null): Todo[] {
  const group = todos
    .filter((t) => t.categoryId === categoryId)
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  const orderMap = new Map(group.map((t, idx) => [t.id, idx]));
  return todos.map((t) => (orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id)! } : t));
}

export function moveCategory(
  categories: Category[],
  draggedId: string,
  targetId: string | null,
  position: DropPosition
): Category[] {
  const dragged = categories.find((c) => c.id === draggedId);
  if (!dragged) return categories;

  // Drop to root level (promote)
  if (targetId === null) {
    const oldParent = dragged.parentId;
    const rootCount = categories.filter((c) => c.parentId === null && c.id !== draggedId).length;
    let next = categories.map((c) =>
      c.id === draggedId ? { ...c, parentId: null, order: rootCount } : c
    );
    next = normalizeSiblingCategoryOrders(next, oldParent);
    return normalizeSiblingCategoryOrders(next, null);
  }

  if (draggedId === targetId) return categories;
  const target = categories.find((c) => c.id === targetId);
  if (!target) return categories;

  // Strict cycle guard: cannot move a category inside itself or any descendant
  if (isDescendant(categories, draggedId, targetId)) {
    return categories;
  }

  const oldParent = dragged.parentId;

  if (position === 'inside') {
    const existingChildren = getChildCategories(categories, targetId).filter(
      (c) => c.id !== draggedId
    );
    let next = categories.map((c) => {
      if (c.id === draggedId) {
        return { ...c, parentId: targetId, order: existingChildren.length };
      }
      if (c.id === targetId && c.collapsed) {
        return { ...c, collapsed: false };
      }
      return c;
    });
    next = normalizeSiblingCategoryOrders(next, oldParent);
    return normalizeSiblingCategoryOrders(next, targetId);
  }

  const newParent = target.parentId;
  const siblingsWithoutDragged = getChildCategories(categories, newParent).filter(
    (c) => c.id !== draggedId
  );
  const targetIndex = siblingsWithoutDragged.findIndex((c) => c.id === targetId);
  const insertIndex = position === 'before' ? targetIndex : targetIndex + 1;
  const orderedIds = [
    ...siblingsWithoutDragged.slice(0, insertIndex).map((c) => c.id),
    draggedId,
    ...siblingsWithoutDragged.slice(insertIndex).map((c) => c.id),
  ];
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));

  let next = categories.map((c) => {
    if (c.id === draggedId) {
      return { ...c, parentId: newParent, order: orderMap.get(c.id) ?? 0 };
    }
    if (orderMap.has(c.id)) {
      return { ...c, order: orderMap.get(c.id)! };
    }
    return c;
  });

  if (oldParent !== newParent) {
    next = normalizeSiblingCategoryOrders(next, oldParent);
  }
  return next;
}

export function moveTodo(
  todos: Todo[],
  draggedId: string,
  targetCategoryId: string | null,
  targetTodoId?: string | null,
  position: 'before' | 'after' = 'after'
): Todo[] {
  const dragged = todos.find((t) => t.id === draggedId);
  if (!dragged) return todos;
  if (targetTodoId === draggedId) return todos;

  const oldCategoryId = dragged.categoryId;
  const targetSiblings = todos
    .filter((t) => t.categoryId === targetCategoryId && t.id !== draggedId)
    .sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));

  let insertIndex = targetSiblings.length;
  if (targetTodoId) {
    const foundIdx = targetSiblings.findIndex((t) => t.id === targetTodoId);
    if (foundIdx !== -1) {
      insertIndex = position === 'before' ? foundIdx : foundIdx + 1;
    }
  }

  const orderedIds = [
    ...targetSiblings.slice(0, insertIndex).map((t) => t.id),
    draggedId,
    ...targetSiblings.slice(insertIndex).map((t) => t.id),
  ];
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));

  let next = todos.map((t) => {
    if (t.id === draggedId) {
      return { ...t, categoryId: targetCategoryId, order: orderMap.get(t.id) ?? 0 };
    }
    if (orderMap.has(t.id)) {
      return { ...t, order: orderMap.get(t.id)! };
    }
    return t;
  });

  if (oldCategoryId !== targetCategoryId) {
    next = normalizeTodoOrders(next, oldCategoryId);
  }
  return next;
}

export function deleteCategoryRecursive(
  categories: Category[],
  todos: Todo[],
  categoryId: string
): { categories: Category[]; todos: Todo[]; removedCategories: number; removedTodos: number } {
  const removeIds = getDescendantIds(categories, categoryId);
  removeIds.add(categoryId);
  const nextCategories = categories.filter((c) => !removeIds.has(c.id));
  const nextTodos = todos.filter((t) => !(t.categoryId && removeIds.has(t.categoryId)));
  return {
    categories: nextCategories,
    todos: nextTodos,
    removedCategories: removeIds.size,
    removedTodos: todos.length - nextTodos.length,
  };
}

export function matchesFilter(
  todo: Todo,
  filter: FilterMode,
  searchQuery: string,
  showCompleted: boolean,
  todayIso: string,
  categoryPathText = '',
  selectedDate: string | null = null
): boolean {
  if (!showCompleted && todo.completed) return false;

  if (filter === 'today') {
    const isDueTodayOrOverdue = todo.dueDate !== null && todo.dueDate <= todayIso;
    if (todo.categoryId !== null && !isDueTodayOrOverdue) return false;
  } else if (filter === 'scheduled') {
    if (selectedDate) {
      if (selectedDate === todayIso) {
        const isDueTodayOrOverdue = todo.dueDate !== null && todo.dueDate <= todayIso;
        const isTodayInbox = todo.categoryId === null && todo.dueDate === null;
        if (!isDueTodayOrOverdue && !isTodayInbox) return false;
      } else if (todo.dueDate !== selectedDate) {
        return false;
      }
    } else if (todo.dueDate === null) {
      return false;
    }
  } else if (filter === 'high') {
    if (todo.priority !== 'high' && todo.priority !== 'urgent') return false;
  }

  const q = searchQuery.trim().toLowerCase();
  if (q) {
    const hay = `${todo.title} ${categoryPathText}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function sortTodosForDisplay(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.order !== b.order) return a.order - b.order;
    if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
      return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
    }
    return a.createdAt.localeCompare(b.createdAt);
  });
}

/**
 * Flat Focus list: only high/urgent tasks across all categories,
 * sorted incomplete-first, then priority desc, then earliest due date first.
 */
export function getFocusedTodosSorted(
  todos: Todo[],
  categories: Category[],
  searchQuery: string,
  showCompleted: boolean,
  todayIso: string
): Todo[] {
  return todos
    .filter((t) => {
      const pathText = getCategoryPath(categories, t.categoryId).join(' ');
      return matchesFilter(t, 'high', searchQuery, showCompleted, todayIso, pathText, null);
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
        return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      }
      if (a.dueDate !== b.dueDate) {
        if (a.dueDate === null) return 1;
        if (b.dueDate === null) return -1;
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.order !== b.order) return a.order - b.order;
      return a.createdAt.localeCompare(b.createdAt);
    });
}

export type DashboardDayBucket = 'past' | 'yesterday' | 'today' | 'tomorrow';

/**
 * Returns tasks for the Home Dashboard bento cards:
 * - past: incomplete tasks strictly before yesterday (< yesterdayIso)
 * - yesterday: tasks due yesterday (open or completed)
 * - today: tasks due today plus uncategorized undated inbox tasks
 * - tomorrow: tasks due tomorrow
 */
export function getDashboardDayTodos(
  todos: Todo[],
  categories: Category[],
  bucket: DashboardDayBucket,
  todayIso: string,
  searchQuery: string,
  showCompleted: boolean
): Todo[] {
  const yesterdayIso = addDaysIso(todayIso, -1);
  const tomorrowIso = addDaysIso(todayIso, 1);
  const q = searchQuery.trim().toLowerCase();

  const filtered = todos.filter((t) => {
    if (!showCompleted && t.completed) return false;

    if (bucket === 'past') {
      if (t.completed || t.dueDate === null || t.dueDate >= yesterdayIso) return false;
    } else if (bucket === 'yesterday') {
      if (t.dueDate !== yesterdayIso) return false;
    } else if (bucket === 'today') {
      const isToday = t.dueDate === todayIso;
      const isTodayInbox = t.categoryId === null && t.dueDate === null;
      if (!isToday && !isTodayInbox) return false;
    } else {
      if (t.dueDate !== tomorrowIso) return false;
    }

    if (q) {
      const pathText = getCategoryPath(categories, t.categoryId).join(' ');
      const hay = `${t.title} ${pathText}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (bucket === 'past') {
    return [...filtered].sort((a, b) => {
      if (a.dueDate !== b.dueDate) {
        return (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
      }
      if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
        return PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
      }
      return a.order - b.order;
    });
  }

  return sortTodosForDisplay(filtered);
}

export interface PaginatedSlice<T> {
  items: T[];
  page: number;
  totalPages: number;
}

export function paginateItems<T>(items: T[], requestedPage: number, pageSize = 3): PaginatedSlice<T> {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const page = Math.min(Math.max(0, requestedPage), totalPages - 1);
  const start = page * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page,
    totalPages,
  };
}

export function getCategoryAncestorIds(
  categories: Category[],
  categoryId: string | null
): string[] {
  if (!categoryId) return [];
  const map = new Map(categories.map((c) => [c.id, c]));
  const ids: string[] = [];
  const visited = new Set<string>();
  let curr = map.get(categoryId);
  while (curr && !visited.has(curr.id)) {
    visited.add(curr.id);
    ids.push(curr.id);
    curr = curr.parentId ? map.get(curr.parentId) : undefined;
  }
  return ids;
}

export function shouldShowCategoryInFilter(
  categoryId: string,
  categories: Category[],
  todos: Todo[],
  filter: FilterMode,
  searchQuery: string,
  showCompleted: boolean,
  todayIso: string,
  selectedDate: string | null = null,
  pinnedIds?: ReadonlySet<string>
): boolean {
  const isUnfilteredTreeMode = filter === 'all' || filter === 'projects';
  if (isUnfilteredTreeMode && !searchQuery.trim()) return true;
  if (pinnedIds?.has(categoryId)) return true;

  const q = searchQuery.trim().toLowerCase();
  const cat = categories.find((c) => c.id === categoryId);
  if (cat && q && cat.name.toLowerCase().includes(q) && isUnfilteredTreeMode) {
    return true;
  }

  const directTodos = todos.filter((t) => t.categoryId === categoryId);
  const pathText = getCategoryPath(categories, categoryId).join(' ');
  if (
    directTodos.some((t) =>
      matchesFilter(t, filter, searchQuery, showCompleted, todayIso, pathText, selectedDate)
    )
  ) {
    return true;
  }

  const children = categories.filter((c) => c.parentId === categoryId);
  return children.some((child) =>
    shouldShowCategoryInFilter(
      child.id,
      categories,
      todos,
      filter,
      searchQuery,
      showCompleted,
      todayIso,
      selectedDate,
      pinnedIds
    )
  );
}

export function getRecursiveFilteredCount(
  categoryId: string,
  categories: Category[],
  todos: Todo[],
  filter: FilterMode,
  searchQuery: string,
  showCompleted: boolean,
  todayIso: string,
  selectedDate: string | null = null
): number {
  const pathText = getCategoryPath(categories, categoryId).join(' ');
  const directMatches = todos
    .filter((t) => t.categoryId === categoryId)
    .filter((t) =>
      matchesFilter(t, filter, searchQuery, showCompleted, todayIso, pathText, selectedDate)
    ).length;

  const children = categories.filter((c) => c.parentId === categoryId);
  return (
    directMatches +
    children.reduce(
      (sum, child) =>
        sum +
        getRecursiveFilteredCount(
          child.id,
          categories,
          todos,
          filter,
          searchQuery,
          showCompleted,
          todayIso,
          selectedDate
        ),
      0
    )
  );
}
