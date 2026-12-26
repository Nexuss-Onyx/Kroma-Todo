import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  Category,
  DragPayload,
  DropPosition,
  FilterMode,
  Priority,
  ThemeMode,
  Todo,
  TodoCountSummary,
} from '../types';
import { ACCENT_MAP } from '../constants/themeMeta';
import {
  getCategoryPath,
  getChildCategories,
  getRecursiveFilteredCount,
  isDescendant,
  matchesFilter,
  shouldShowCategoryInFilter,
  sortTodosForDisplay,
} from '../utils/workspaceLogic';
import { PixelCategoryIcon, PixelGripGlyph } from './PixelArt';
import { TodoRow } from './TodoRow';
import { PortalPopover } from './PortalPopover';
import { useLongPressContext, type ContextAnchor } from '../hooks/useLongPressContext';

interface CategoryNodeProps {
  category: Category;
  depth: number;
  categories: Category[];
  todos: Todo[];
  counts: Map<string, TodoCountSummary>;
  theme: ThemeMode;
  filter: FilterMode;
  searchQuery: string;
  showCompleted: boolean;
  todayIso: string;
  selectedDate: string | null;
  pinnedCategoryIds?: ReadonlySet<string>;
  taskCountsByDate: Map<string, number>;
  dragPayload: DragPayload | null;
  onToggleCollapse: (categoryId: string) => void;
  onRequestAddSubcategory: (parentId: string) => void;
  onRequestEditCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string) => void;
  onAddTodoInline: (categoryId: string, title: string, priority?: Priority) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodo: (
    id: string,
    patch: Partial<Pick<Todo, 'title' | 'priority' | 'dueDate' | 'categoryId'>>
  ) => void;
  onDeleteTodo: (id: string) => void;
  onOpenContextModal?: (
    target: { type: 'todo'; todo: Todo } | { type: 'category'; category: Category },
    anchor: ContextAnchor
  ) => void;
  onDragStartTodo: (id: string) => void;
  onDragStartCategory: (id: string) => void;
  onDragEnd: () => void;
  onDropTodoOnRow: (targetTodoId: string, targetCategoryId: string | null, position: 'before' | 'after') => void;
  onDropTodoOnCategory: (targetCategoryId: string) => void;
  onDropCategoryOnCategory: (targetCategoryId: string, position: DropPosition) => void;
}

export function CategoryNode({
  category,
  depth,
  categories,
  todos,
  counts,
  theme,
  filter,
  searchQuery,
  showCompleted,
  todayIso,
  selectedDate,
  pinnedCategoryIds,
  taskCountsByDate,
  dragPayload,
  onToggleCollapse,
  onRequestAddSubcategory,
  onRequestEditCategory,
  onDeleteCategory,
  onAddTodoInline,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onOpenContextModal,
  onDragStartTodo,
  onDragStartCategory,
  onDragEnd,
  onDropTodoOnRow,
  onDropTodoOnCategory,
  onDropCategoryOnCategory,
}: CategoryNodeProps) {
  const [inlineAdding, setInlineAdding] = useState(false);
  const [inlineTitle, setInlineTitle] = useState('');
  const [dropState, setDropState] = useState<'none' | 'before' | 'inside' | 'after'>('none');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const headerLongPress = useLongPressContext((anchor) => {
    closeMenu();
    onOpenContextModal?.({ type: 'category', category }, anchor);
  });

  const accent = ACCENT_MAP[category.accent];
  const accentText = theme === 'dark' ? accent.darkText : accent.lightText;
  const accentBg = theme === 'dark' ? accent.softBgDark : accent.softBgLight;
  const summary = counts.get(category.id) ?? {
    open: 0,
    total: 0,
    directOpen: 0,
    directTotal: 0,
  };

  const pathText = getCategoryPath(categories, category.id).join(' ');
  const visibleTodos = sortTodosForDisplay(
    todos
      .filter((t) => t.categoryId === category.id)
      .filter((t) =>
        matchesFilter(t, filter, searchQuery, showCompleted, todayIso, pathText, selectedDate)
      )
  );

  const visibleChildren = getChildCategories(categories, category.id).filter((child) =>
    shouldShowCategoryInFilter(
      child.id,
      categories,
      todos,
      filter,
      searchQuery,
      showCompleted,
      todayIso,
      selectedDate,
      pinnedCategoryIds
    )
  );

  const isFiltering = filter !== 'all' || searchQuery.trim().length > 0;
  const isExpanded = !category.collapsed;
  const displayCountLabel = isFiltering
    ? `${getRecursiveFilteredCount(
        category.id,
        categories,
        todos,
        filter,
        searchQuery,
        showCompleted,
        todayIso,
        selectedDate
      )}`
    : `${summary.open}${summary.total > summary.open ? `/${summary.total}` : ''}`;

  const isDraggedSelf = dragPayload?.type === 'category' && dragPayload.id === category.id;
  const canAcceptCategoryDrop =
    dragPayload?.type === 'category' &&
    dragPayload.id !== category.id &&
    !isDescendant(categories, dragPayload.id, category.id);

  const canAcceptTodoDrop = dragPayload?.type === 'todo';

  const handleHeaderDragOver = (e: React.DragEvent) => {
    if (!canAcceptCategoryDrop && !canAcceptTodoDrop) return;
    e.preventDefault();
    e.stopPropagation();

    if (dragPayload?.type === 'todo') {
      setDropState('inside');
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / Math.max(rect.height, 1);
    if (ratio < 0.26) setDropState('before');
    else if (ratio > 0.74) setDropState('after');
    else setDropState('inside');
  };

  const handleHeaderDrop = (e: React.DragEvent) => {
    if (!canAcceptCategoryDrop && !canAcceptTodoDrop) return;
    e.preventDefault();
    e.stopPropagation();
    const currentDrop = dropState;
    setDropState('none');

    if (dragPayload?.type === 'todo') {
      onDropTodoOnCategory(category.id);
      return;
    }
    if (dragPayload?.type === 'category' && currentDrop !== 'none') {
      onDropCategoryOnCategory(category.id, currentDrop);
    }
  };

  const handleInlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) return;
    onAddTodoInline(category.id, trimmed, 'none');
    setInlineTitle('');
    setInlineAdding(false);
  };

  // Root level renders as a sleek frosted single-elevation surface; nested subcategories indent cleanly with hairline guides
  const isRoot = depth === 0;
  const doneCount = Math.max(0, summary.total - summary.open);
  const progressRatio = summary.total > 0 ? doneCount / summary.total : 0;

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: isDraggedSelf ? 0.35 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      data-testid={`category-node-${category.id}`}
      className={
        isRoot
          ? 'glass-panel specular-rim rounded-2xl p-2 transition-colors duration-200 sm:p-2.5'
          : 'relative'
      }
    >
      {/* Whisper-thin glanceable completion progress hairline on root cards */}
      {isRoot && summary.total > 0 && doneCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-3 right-3 h-[2px] overflow-hidden rounded-full bg-[var(--border-hairline)]"
        >
          <motion.span
            initial={false}
            animate={{ width: `${Math.round(progressRatio * 100)}%` }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="block h-full rounded-full"
            style={{ backgroundColor: accentText, opacity: 0.78 }}
          />
        </span>
      )}
      {/* Category Header */}
      <div
        draggable
        data-testid={`category-header-${category.id}`}
        {...headerLongPress}
        onDragStart={(e) => {
          const dt = e.dataTransfer;
          if (dt) {
            dt.effectAllowed = 'move';
            dt.setData('text/plain', JSON.stringify({ type: 'category', id: category.id }));
          }
          onDragStartCategory(category.id);
        }}
        onDragEnd={() => {
          setDropState('none');
          onDragEnd();
        }}
        onDragOver={handleHeaderDragOver}
        onDragLeave={() => setDropState('none')}
        onDrop={handleHeaderDrop}
        className="group relative flex min-h-[38px] items-center gap-2 rounded-xl pl-1 pr-1.5 py-1 transition-all duration-150 hover:bg-[var(--glass-surface-hover)]"
        style={{
          boxShadow:
            dropState === 'inside'
              ? 'inset 0 0 0 1.5px var(--chrome-solid)'
              : 'none',
          backgroundColor:
            dropState === 'inside' ? 'var(--chrome-soft)' : undefined,
        }}
      >
        {/* Reorder Hairline Drop Lines */}
        {dropState === 'before' && (
          <span
            className="pointer-events-none absolute -top-0.5 left-2 right-2 h-[2px] rounded-full"
            style={{ backgroundColor: 'var(--chrome-solid)' }}
          />
        )}
        {dropState === 'after' && (
          <span
            className="pointer-events-none absolute -bottom-0.5 left-2 right-2 h-[2px] rounded-full"
            style={{ backgroundColor: 'var(--chrome-solid)' }}
          />
        )}

        {/* Hover-Only Subtle Drag Grip (keeps chevron + icon axis locked) */}
        <span
          className={`pointer-events-none absolute hidden h-4 w-2.5 items-center justify-center text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-60 sm:flex ${
            isRoot ? '-left-1.5' : '-left-3'
          }`}
          title="Drag to reorder or drop onto another category to nest"
          aria-hidden="true"
        >
          <PixelGripGlyph className="h-2.5 w-2.5" />
        </span>

        {/* Expand/Collapse Toggle (no harsh focus ring on mouse click) */}
        <button
          type="button"
          onClick={() => onToggleCollapse(category.id)}
          aria-expanded={isExpanded}
          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} '${category.name}'`}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)]"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              isExpanded ? 'rotate-90' : ''
            }`}
          />
        </button>

        {/* Pixel Icon Badge */}
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: accentBg, color: accentText }}
          aria-hidden="true"
        >
          <PixelCategoryIcon icon={category.icon} className="h-3.5 w-3.5" />
        </span>

        {/* Category Name + Unboxed Tabular Count */}
        <button
          type="button"
          onClick={() => onToggleCollapse(category.id)}
          className="flex min-w-0 flex-1 items-baseline gap-2 py-1 text-left"
        >
          <span
            className={`truncate font-display tracking-tight ${
              isRoot ? 'text-[15.5px] font-semibold' : 'text-[14px] font-semibold'
            }`}
            style={{ color: 'var(--text-primary)' }}
          >
            {category.name}
          </span>
          <span className="shrink-0 font-mono text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
            {displayCountLabel}
          </span>
        </button>

        {/* Icon-First Category Actions */}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            data-no-longpress="true"
            onClick={() => {
              if (!isExpanded) onToggleCollapse(category.id);
              setInlineAdding(true);
            }}
            aria-label={`Add task to '${category.name}'`}
            title="Add task here"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-80 transition-all hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          {/* Desktop inline action buttons */}
          <div className="hidden items-center gap-0.5 sm:flex">
            <button
              type="button"
              data-no-longpress="true"
              onClick={() => onRequestAddSubcategory(category.id)}
              aria-label={`Add subcategory inside '${category.name}'`}
              title="Add subcategory"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-no-longpress="true"
              onClick={() => onRequestEditCategory(category)}
              aria-label={`Edit '${category.name}'`}
              title="Edit category"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-no-longpress="true"
              onClick={() => onDeleteCategory(category.id)}
              aria-label={`Delete '${category.name}'`}
              title="Delete category"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-0 transition-all hover:bg-[var(--chrome-soft)] hover:text-[var(--text-primary)] group-hover:opacity-100 focus-visible:opacity-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Mobile compact overflow menu (portaled to avoid clipping) */}
          <div className="sm:hidden">
            <button
              ref={menuBtnRef}
              type="button"
              data-no-longpress="true"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`More options for '${category.name}'`}
              aria-expanded={menuOpen}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)]"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            <PortalPopover
              open={menuOpen}
              anchorRef={menuBtnRef}
              onClose={closeMenu}
              align="right"
              className="w-44 p-1.5"
            >
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onRequestAddSubcategory(category.id);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-surface-hover)]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Add subcategory</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onRequestEditCategory(category);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--glass-surface-hover)]"
              >
                <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onDeleteCategory(category.id);
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </PortalPopover>
          </div>
        </div>
      </div>

      {/* Expanded Children: Inline Composer, Todos, Infinite Subcategories */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0, overflow: 'hidden' }}
            animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }}
            exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <div
              className={`relative mt-0.5 space-y-1 pb-1 ${
                depth < 4 ? 'pl-[30px] sm:pl-[34px]' : 'pl-[20px]'
              }`}
            >
              {/* Crisp 1px vertical hairline guide anchored strictly below parent chevron center (16px) */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-[16px] top-0 w-px"
                style={{ backgroundColor: 'var(--tree-line)' }}
              />

              {/* Inline Quick Add Input right beneath the header so it's immediately visible */}
              {inlineAdding && (
                <form
                  onSubmit={handleInlineSubmit}
                  className="my-1 flex items-center gap-1.5 rounded-xl px-2 py-1"
                  style={{ backgroundColor: 'var(--glass-inset)' }}
                >
                  <label htmlFor={`inline-add-${category.id}`} className="sr-only">
                    New task inside {category.name}
                  </label>
                  <input
                    id={`inline-add-${category.id}`}
                    autoFocus
                    type="text"
                    value={inlineTitle}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setInlineTitle('');
                        setInlineAdding(false);
                      }
                    }}
                    placeholder={`Add task in ${category.name}…`}
                    className="min-w-0 flex-1 bg-transparent py-1.5 text-sm font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <button
                    type="submit"
                    className="h-8 shrink-0 rounded-lg px-3 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--chrome-solid)',
                      color: 'var(--chrome-ink)',
                    }}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInlineTitle('');
                      setInlineAdding(false);
                    }}
                    className="h-8 shrink-0 rounded-lg px-2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                </form>
              )}

              {/* Direct Todos in this Category */}
              <AnimatePresence initial={false}>
                {visibleTodos.map((todo) => (
                  <TodoRow
                    key={todo.id}
                    todo={todo}
                    categories={categories}
                    theme={theme}
                    dragPayload={dragPayload}
                    taskCountsByDate={taskCountsByDate}
                    onToggleComplete={onToggleTodo}
                    onUpdateTodo={onUpdateTodo}
                    onDeleteTodo={onDeleteTodo}
                    onOpenContextModal={(t, anchor) =>
                      onOpenContextModal?.({ type: 'todo', todo: t }, anchor)
                    }
                    onDragStartTodo={onDragStartTodo}
                    onDragEnd={onDragEnd}
                    onDropTodoOnRow={onDropTodoOnRow}
                  />
                ))}
              </AnimatePresence>

              {/* Nested Subcategories (Infinite Recursion) */}
              {visibleChildren.length > 0 && (
                <div className="mt-1 space-y-1">
                  <AnimatePresence initial={false}>
                    {visibleChildren.map((child) => (
                      <CategoryNode
                        key={child.id}
                        category={child}
                        depth={depth + 1}
                        categories={categories}
                        todos={todos}
                        counts={counts}
                        theme={theme}
                        filter={filter}
                        searchQuery={searchQuery}
                        showCompleted={showCompleted}
                        todayIso={todayIso}
                        selectedDate={selectedDate}
                        pinnedCategoryIds={pinnedCategoryIds}
                        taskCountsByDate={taskCountsByDate}
                        dragPayload={dragPayload}
                        onToggleCollapse={onToggleCollapse}
                        onRequestAddSubcategory={onRequestAddSubcategory}
                        onRequestEditCategory={onRequestEditCategory}
                        onDeleteCategory={onDeleteCategory}
                        onAddTodoInline={onAddTodoInline}
                        onToggleTodo={onToggleTodo}
                        onUpdateTodo={onUpdateTodo}
                        onDeleteTodo={onDeleteTodo}
                        onOpenContextModal={onOpenContextModal}
                        onDragStartTodo={onDragStartTodo}
                        onDragStartCategory={onDragStartCategory}
                        onDragEnd={onDragEnd}
                        onDropTodoOnRow={onDropTodoOnRow}
                        onDropTodoOnCategory={onDropTodoOnCategory}
                        onDropCategoryOnCategory={onDropCategoryOnCategory}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}

              {/* Empty Drop Hint */}
              {visibleTodos.length === 0 && visibleChildren.length === 0 && !inlineAdding && (
                <button
                  type="button"
                  onClick={() => setInlineAdding(true)}
                  className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <Plus className="h-3 w-3" />
                  <span>Drop a task or add one here</span>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
