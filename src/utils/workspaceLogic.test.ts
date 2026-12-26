import test from 'node:test';
import assert from 'node:assert/strict';
import type { Category, Todo } from '../types';
import {
  buildCalendarMonthGrid,
  classifyDueDate,
  cyclePriority,
  deleteCategoryRecursive,
  flattenCategoryTree,
  formatShortDate,
  getCategoryAncestorIds,
  getCategoryPath,
  getDashboardDayTodos,
  getDateStripRange,
  getFocusedTodosSorted,
  getRecursiveFilteredCount,
  getRecursiveTodoCounts,
  isDescendant,
  matchesFilter,
  moveCategory,
  moveTodo,
  paginateItems,
  shouldShowCategoryInFilter,
} from './workspaceLogic';

const sampleCategories: Category[] = [
  { id: 'c1', name: 'Product', parentId: null, order: 0, accent: 'pistachio', icon: 'cube', collapsed: false, createdAt: '2026-12-01' },
  { id: 'c2', name: 'Design', parentId: 'c1', order: 0, accent: 'cherry', icon: 'frame', collapsed: false, createdAt: '2026-12-02' },
  { id: 'c3', name: 'Icons', parentId: 'c2', order: 0, accent: 'cyan', icon: 'spark', collapsed: false, createdAt: '2026-12-03' },
  { id: 'c4', name: 'Personal', parentId: null, order: 1, accent: 'sage', icon: 'leaf', collapsed: false, createdAt: '2026-12-04' },
];

const sampleTodos: Todo[] = [
  { id: 't1', title: 'Daily stretch', completed: false, categoryId: null, order: 0, priority: 'low', dueDate: '2026-12-26', createdAt: '2026-12-01', completedAt: null },
  { id: 't2', title: 'Pixel flags', completed: false, categoryId: 'c3', order: 0, priority: 'urgent', dueDate: '2026-12-25', createdAt: '2026-12-02', completedAt: null },
  { id: 't3', title: 'Done mockup', completed: true, categoryId: 'c2', order: 0, priority: 'medium', dueDate: null, createdAt: '2026-12-03', completedAt: '2026-12-05' },
  { id: 't4', title: 'Launch notes', completed: false, categoryId: 'c1', order: 0, priority: 'high', dueDate: '2026-12-27', createdAt: '2026-12-04', completedAt: null },
];

test('isDescendant detects deep nesting and prevents cycles', () => {
  assert.equal(isDescendant(sampleCategories, 'c1', 'c3'), true);
  assert.equal(isDescendant(sampleCategories, 'c1', 'c1'), true);
  assert.equal(isDescendant(sampleCategories, 'c3', 'c1'), false);
  assert.equal(isDescendant(sampleCategories, 'c4', 'c2'), false);
});

test('moveCategory nests safely and blocks dropping into own descendant', () => {
  const blocked = moveCategory(sampleCategories, 'c1', 'c3', 'inside');
  assert.equal(blocked.find((c) => c.id === 'c1')?.parentId, null);

  const nested = moveCategory(sampleCategories, 'c4', 'c3', 'inside');
  assert.equal(nested.find((c) => c.id === 'c4')?.parentId, 'c3');

  const promoted = moveCategory(nested, 'c4', null, 'after');
  assert.equal(promoted.find((c) => c.id === 'c4')?.parentId, null);
});

test('moveCategory reorders siblings cleanly', () => {
  const reordered = moveCategory(sampleCategories, 'c4', 'c1', 'before');
  assert.equal(reordered.find((c) => c.id === 'c4')?.order, 0);
  assert.equal(reordered.find((c) => c.id === 'c1')?.order, 1);
});

test('moveTodo moves across uncategorized Today and deep subcategories', () => {
  const movedIn = moveTodo(sampleTodos, 't1', 'c3');
  assert.equal(movedIn.find((t) => t.id === 't1')?.categoryId, 'c3');
  assert.equal(movedIn.find((t) => t.id === 't1')?.order, 1);

  const movedBefore = moveTodo(movedIn, 't1', 'c3', 't2', 'before');
  assert.equal(movedBefore.find((t) => t.id === 't1')?.order, 0);
  assert.equal(movedBefore.find((t) => t.id === 't2')?.order, 1);

  const movedBackToToday = moveTodo(movedBefore, 't2', null);
  assert.equal(movedBackToToday.find((t) => t.id === 't2')?.categoryId, null);
});

test('recursive todo counts aggregate across arbitrary nesting depth', () => {
  const counts = getRecursiveTodoCounts(sampleCategories, sampleTodos);
  assert.deepEqual(counts.get('c3'), { open: 1, total: 1, directOpen: 1, directTotal: 1 });
  assert.deepEqual(counts.get('c2'), { open: 1, total: 2, directOpen: 0, directTotal: 1 });
  assert.deepEqual(counts.get('c1'), { open: 2, total: 3, directOpen: 1, directTotal: 1 });
  assert.deepEqual(counts.get('c4'), { open: 0, total: 0, directOpen: 0, directTotal: 0 });
});

test('getCategoryPath and flattenCategoryTree reflect hierarchy', () => {
  assert.deepEqual(getCategoryPath(sampleCategories, 'c3'), ['Product', 'Design', 'Icons']);
  assert.deepEqual(getCategoryPath(sampleCategories, null), ['Today']);
  const flat = flattenCategoryTree(sampleCategories);
  assert.equal(flat[0].path, 'Product');
  assert.equal(flat[2].path, 'Product / Design / Icons');
  assert.equal(flat[2].depth, 2);
});

test('deleteCategoryRecursive removes descendants and their todos only', () => {
  const result = deleteCategoryRecursive(sampleCategories, sampleTodos, 'c2');
  assert.equal(result.removedCategories, 2);
  assert.equal(result.removedTodos, 2);
  assert.deepEqual(result.categories.map((c) => c.id), ['c1', 'c4']);
  assert.deepEqual(result.todos.map((t) => t.id), ['t1', 't4']);
});

test('date classification and formatting handle overdue, today, and tomorrow', () => {
  const today = '2026-12-26';
  assert.equal(classifyDueDate('2026-12-25', today), 'overdue');
  assert.equal(classifyDueDate('2026-12-26', today), 'today');
  assert.equal(classifyDueDate('2026-12-27', today), 'tomorrow');
  assert.equal(formatShortDate('2026-12-26', today), 'Today');
  assert.equal(formatShortDate('2026-12-27', today), 'Tomorrow');
  assert.equal(formatShortDate('2026-12-25', today), 'Dec 25 · late');
});

test('filters and priority cycle behave deterministically', () => {
  const today = '2026-12-26';
  assert.equal(matchesFilter(sampleTodos[0], 'today', '', false, today), true);
  assert.equal(matchesFilter(sampleTodos[3], 'today', '', false, today), false);
  assert.equal(matchesFilter(sampleTodos[1], 'high', '', false, today), true);
  assert.equal(matchesFilter(sampleTodos[2], 'all', '', false, today), false);
  assert.equal(matchesFilter(sampleTodos[2], 'all', '', true, today), true);
  assert.equal(shouldShowCategoryInFilter('c1', sampleCategories, sampleTodos, 'high', '', false, today), true);
  assert.equal(shouldShowCategoryInFilter('c4', sampleCategories, sampleTodos, 'high', '', false, today), false);
  assert.equal(cyclePriority('none'), 'low');
  assert.equal(cyclePriority('urgent'), 'none');
});

test('getDateStripRange builds 13 days centered on today (-6 to +6)', () => {
  const strip = getDateStripRange('2026-12-26', 6, '2026-12-26');
  assert.equal(strip.length, 13);
  assert.equal(strip[0].iso, '2026-12-20');
  assert.equal(strip[0].offsetFromToday, -6);
  assert.equal(strip[6].iso, '2026-12-26');
  assert.equal(strip[6].offsetFromToday, 0);
  assert.equal(strip[12].iso, '2027-01-01');
  assert.equal(strip[12].offsetFromToday, 6);
});

test('buildCalendarMonthGrid returns 42 Monday-first cells and exact date filter matches', () => {
  const grid = buildCalendarMonthGrid(2026, 11); // December 2026
  assert.equal(grid.length, 42);
  // Dec 1, 2026 is Tuesday -> index 0 should be Nov 30, 2026 (Monday)
  assert.equal(grid[0].iso, '2026-11-30');
  assert.equal(grid[0].inMonth, false);
  assert.equal(grid[1].iso, '2026-12-01');
  assert.equal(grid[1].inMonth, true);

  // Exact selected date filter under 'scheduled'
  assert.equal(matchesFilter(sampleTodos[0], 'scheduled', '', false, '2026-12-26', '', '2026-12-26'), true);
  assert.equal(matchesFilter(sampleTodos[3], 'scheduled', '', false, '2026-12-26', '', '2026-12-26'), false);
  assert.equal(matchesFilter(sampleTodos[3], 'scheduled', '', false, '2026-12-26', '', '2026-12-27'), true);
  assert.equal(
    shouldShowCategoryInFilter('c1', sampleCategories, sampleTodos, 'scheduled', '', false, '2026-12-26', '2026-12-27'),
    true
  );
  assert.equal(
    shouldShowCategoryInFilter('c1', sampleCategories, sampleTodos, 'scheduled', '', false, '2026-12-26', '2026-12-30'),
    false
  );
  assert.equal(
    getRecursiveFilteredCount('c1', sampleCategories, sampleTodos, 'high', '', false, '2026-12-26'),
    2
  );
  assert.equal(
    getRecursiveFilteredCount('c1', sampleCategories, sampleTodos, 'scheduled', '', false, '2026-12-26', '2026-12-27'),
    1
  );
});

test('pinnedIds keeps newly created empty subcategories visible under active filters', () => {
  const today = '2026-12-26';
  const withEmptySub: Category[] = [
    ...sampleCategories,
    { id: 'c5', name: 'Drafts', parentId: 'c4', order: 0, accent: 'cyan', icon: 'flag', collapsed: false, createdAt: '2026-12-06' },
  ];
  assert.equal(
    shouldShowCategoryInFilter('c4', withEmptySub, sampleTodos, 'today', '', false, today),
    false
  );
  const pinned = new Set(getCategoryAncestorIds(withEmptySub, 'c5'));
  assert.deepEqual([...pinned].sort(), ['c4', 'c5']);
  assert.equal(
    shouldShowCategoryInFilter('c4', withEmptySub, sampleTodos, 'today', '', false, today, null, pinned),
    true
  );
  assert.equal(
    shouldShowCategoryInFilter('c5', withEmptySub, sampleTodos, 'today', '', false, today, null, pinned),
    true
  );
});

test('getFocusedTodosSorted orders urgent/high by priority desc then due date asc', () => {
  const today = '2026-12-26';
  const extraTodos: Todo[] = [
    ...sampleTodos,
    { id: 't5', title: 'High undated', completed: false, categoryId: 'c4', order: 0, priority: 'high', dueDate: null, createdAt: '2026-12-05', completedAt: null },
    { id: 't6', title: 'High today', completed: false, categoryId: 'c4', order: 1, priority: 'high', dueDate: '2026-12-26', createdAt: '2026-12-06', completedAt: null },
    { id: 't7', title: 'Urgent done', completed: true, categoryId: null, order: 0, priority: 'urgent', dueDate: '2026-12-24', createdAt: '2026-12-01', completedAt: '2026-12-25' },
  ];
  const activeOnly = getFocusedTodosSorted(extraTodos, sampleCategories, '', false, today);
  assert.deepEqual(activeOnly.map((t) => t.id), ['t2', 't6', 't4', 't5']);

  const withCompleted = getFocusedTodosSorted(extraTodos, sampleCategories, '', true, today);
  assert.deepEqual(withCompleted.map((t) => t.id), ['t2', 't6', 't4', 't5', 't7']);

  // Merged Date+Today shows overdue tasks (t2) on todayIso, but exact date on other days
  assert.equal(matchesFilter(sampleTodos[1], 'scheduled', '', false, today, '', today), true);
  assert.equal(matchesFilter(sampleTodos[1], 'scheduled', '', false, today, '', '2026-12-27'), false);
});

test('getDashboardDayTodos separates past, yesterday, today/inbox, and tomorrow', () => {
  const today = '2026-12-26';
  const extraTodos: Todo[] = [
    ...sampleTodos,
    { id: 't_older', title: 'Two days late', completed: false, categoryId: 'c1', order: 2, priority: 'high', dueDate: '2026-12-24', createdAt: '2026-12-01', completedAt: null },
    { id: 't_inbox', title: 'Undated inbox note', completed: false, categoryId: null, order: 1, priority: 'none', dueDate: null, createdAt: '2026-12-05', completedAt: null },
    { id: 't_ydone', title: 'Done yesterday', completed: true, categoryId: 'c4', order: 0, priority: 'none', dueDate: '2026-12-25', createdAt: '2026-12-05', completedAt: '2026-12-25' },
  ];

  // t2 is 2026-12-25 (yesterday), t_older is 2026-12-24 (past)
  const pastList = getDashboardDayTodos(extraTodos, sampleCategories, 'past', today, '', false);
  assert.deepEqual(pastList.map((t) => t.id), ['t_older']);

  const yesterdayList = getDashboardDayTodos(extraTodos, sampleCategories, 'yesterday', today, '', false);
  assert.deepEqual(yesterdayList.map((t) => t.id), ['t2']);

  const yesterdayWithDone = getDashboardDayTodos(extraTodos, sampleCategories, 'yesterday', today, '', true);
  assert.deepEqual(yesterdayWithDone.map((t) => t.id), ['t2', 't_ydone']);

  const todayList = getDashboardDayTodos(extraTodos, sampleCategories, 'today', today, '', false);
  assert.deepEqual(todayList.map((t) => t.id), ['t1', 't_inbox']);

  const tomorrowList = getDashboardDayTodos(extraTodos, sampleCategories, 'tomorrow', today, '', false);
  assert.deepEqual(tomorrowList.map((t) => t.id), ['t4']);

  const filteredTomorrow = getDashboardDayTodos(extraTodos, sampleCategories, 'tomorrow', today, 'Product', false);
  assert.deepEqual(filteredTomorrow.map((t) => t.id), ['t4']);
});

test('paginateItems slices 3 rows per page and projects filter shows all categories', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const p0 = paginateItems(items, 0, 3);
  assert.deepEqual(p0, { items: ['a', 'b', 'c'], page: 0, totalPages: 3 });

  const p2 = paginateItems(items, 2, 3);
  assert.deepEqual(p2, { items: ['g'], page: 2, totalPages: 3 });

  const clamped = paginateItems(items, 99, 3);
  assert.deepEqual(clamped, { items: ['g'], page: 2, totalPages: 3 });

  assert.equal(
    shouldShowCategoryInFilter('c4', sampleCategories, sampleTodos, 'projects', '', false, '2026-12-26'),
    true
  );
  assert.equal(
    shouldShowCategoryInFilter('c4', sampleCategories, sampleTodos, 'projects', 'Product', false, '2026-12-26'),
    false
  );
});


