import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FolderPlus,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  Sun,
  Sunrise,
  Trash2,
} from 'lucide-react';
import type {
  Category,
  DragPayload,
  DropPosition,
  Priority,
  ThemeMode,
  Todo,
  TodoCountSummary,
} from '../types';
import { ACCENT_MAP } from '../constants/themeMeta';
import { addDaysIso, isDescendant, paginateItems } from '../utils/workspaceLogic';
import { PixelCategoryIcon, PixelEmptyStateArt, PixelGripGlyph } from './PixelArt';
import { TodoRow } from './TodoRow';
import { CategoryNode } from './CategoryNode';
import { PortalPopover } from './PortalPopover';
import { useLongPressContext, type ContextAnchor } from '../hooks/useLongPressContext';

interface HomeDashboardProps {
  categories: Category[];
  visibleRootCategories: Category[];
  todos: Todo[];
  pastTodos: Todo[];
  todayTodos: Todo[];
  yesterdayTodos: Todo[];
  tomorrowTodos: Todo[];
  counts: Map<string, TodoCountSummary>;
  theme: ThemeMode;
  todayIso: string;
  searchQuery: string;
  showCompleted: boolean;
  pinnedCategoryIds: ReadonlySet<string>;
  taskCountsByDate: Map<string, number>;
  dragPayload: DragPayload | null;
  onAddTodo: (payload: {
    title: string;
    categoryId: string | null;
    priority: Priority;
    dueDate: string | null;
  }) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodo: (
    id: string,
    patch: Partial<Pick<Todo, 'title' | 'priority' | 'dueDate' | 'categoryId'>>
  ) => void;
  onDeleteTodo: (id: string) => void;
  onOpenContextModal: (
    target: { type: 'todo'; todo: Todo } | { type: 'category'; category: Category },
    anchor: ContextAnchor
  ) => void;
  onJumpToDatedFromCard: (iso: string, originRect: DOMRect | null, label: string) => void;
  onToggleCategoryCollapse: (categoryId: string) => void;
  onRequestNewCategory: (parentId: string | null) => void;
  onRequestEditCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string) => void;
  onDragStartTodo: (id: string) => void;
  onDragStartCategory: (id: string) => void;
  onDragEnd: () => void;
  onDropTodoOnRow: (
    targetTodoId: string,
    targetCategoryId: string | null,
    position: 'before' | 'after'
  ) => void;
  onDropTodoOnCategory: (targetCategoryId: string | null) => void;
  onDropCategoryOnCategory: (targetCategoryId: string | null, position: DropPosition) => void;
}

interface DayQuickInputProps {
  placeholder: string;
  accentColor: string;
  accentInk: string;
  onSubmitTitle: (title: string) => void;
  onCancel: () => void;
}

function DayQuickInput({
  placeholder,
  accentColor,
  accentInk,
  onSubmitTitle,
  onCancel,
}: DayQuickInputProps) {
  const [title, setTitle] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = title.trim();
        if (!trimmed) return;
        onSubmitTitle(trimmed);
        setTitle('');
      }}
      className="mb-1.5 flex items-center gap-1.5 rounded-xl px-2 py-1"
      style={{ backgroundColor: 'var(--glass-inset)' }}
    >
      <input
        autoFocus
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel();
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent py-1 text-xs font-medium placeholder:text-[var(--text-muted)] focus:outline-none sm:text-[13px]"
        style={{ color: 'var(--text-primary)' }}
      />
      <button
        type="submit"
        className="h-7 shrink-0 rounded-lg px-2.5 text-[11px] font-semibold"
        style={{ backgroundColor: accentColor, color: accentInk }}
      >
        Add
      </button>
    </form>
  );
}

/**
 * Minimal dot-only pagination control with Prev/Next chevrons (no 1 2 3 4 numbers).
 */
function DotPager({
  page,
  totalPages,
  theme,
  onChangePage,
  label,
}: {
  page: number;
  totalPages: number;
  theme: ThemeMode;
  onChangePage: (next: number) => void;
  label: string;
}) {
  if (totalPages <= 1) return null;
  const activeColor = 'var(--text-primary)';

  return (
    <div
      className="mt-1.5 flex items-center justify-center gap-2 pt-1"
      aria-label={`${label} pages`}
      data-testid={`pager-${label.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <button
        type="button"
        onClick={() => onChangePage((page - 1 + totalPages) % totalPages)}
        aria-label={`Previous ${label} page`}
        className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] active:scale-90"
      >
        <ChevronLeft className="h-3 w-3" />
      </button>

      <div className="flex items-center gap-1.5">
        {Array.from({ length: totalPages }).map((_, idx) => {
          const active = idx === page;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onChangePage(idx)}
              aria-label={`Show ${label} group ${idx + 1}`}
              aria-pressed={active}
              className="flex h-4 items-center justify-center px-0.5"
            >
              <span
                className="block rounded-full transition-all duration-200"
                style={{
                  width: active ? '12px' : '5px',
                  height: '5px',
                  backgroundColor: active ? activeColor : 'var(--text-muted)',
                  opacity: active ? 1 : 0.4,
                }}
              />
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onChangePage((page + 1) % totalPages)}
        aria-label={`Next ${label} page`}
        className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] active:scale-90"
      >
        <ChevronRight className="h-3 w-3" />
      </button>
    </div>
  );
}

/**
 * Tiny top-center ChevronUp notch button on each day card that smoothly docks
 * the card up into the Dated top bar rail on that exact date.
 */
function TopCardDockHandle({
  label,
  testId,
  onDock,
}: {
  label: string;
  testId: string;
  onDock: (e: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      onClick={onDock}
      aria-label={`Open ${label} in date timeline`}
      title={`Jump to ${label} in date timeline`}
      data-testid={testId}
      className="group/dock absolute left-1/2 top-0.5 flex h-4 w-8 -translate-x-1/2 items-center justify-center rounded-b-lg text-[var(--text-muted)] opacity-65 transition-all duration-150 hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] hover:opacity-100 active:scale-90"
    >
      <ChevronUp className="h-3 w-3 transition-transform duration-150 group-hover/dock:-translate-y-0.5" />
    </button>
  );
}

interface ProjectRowTileProps {
  category: Category;
  categories: Category[];
  summary: TodoCountSummary;
  theme: ThemeMode;
  dragPayload: DragPayload | null;
  onToggleCollapse: (categoryId: string) => void;
  onRequestAddSubcategory: (parentId: string) => void;
  onRequestEditCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string) => void;
  onOpenContextModal: (category: Category, anchor: ContextAnchor) => void;
  onDragStartCategory: (id: string) => void;
  onDragEnd: () => void;
  onDropTodoOnCategory: (targetCategoryId: string) => void;
  onDropCategoryOnCategory: (targetCategoryId: string, position: DropPosition) => void;
}

function ProjectRowTile({
  category,
  categories,
  summary,
  theme,
  dragPayload,
  onToggleCollapse,
  onRequestAddSubcategory,
  onRequestEditCategory,
  onDeleteCategory,
  onOpenContextModal,
  onDragStartCategory,
  onDragEnd,
  onDropTodoOnCategory,
  onDropCategoryOnCategory,
}: ProjectRowTileProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropState, setDropState] = useState<'none' | 'before' | 'inside' | 'after'>('none');
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const longPressHandlers = useLongPressContext((anchor) => {
    closeMenu();
    onOpenContextModal(category, anchor);
  });

  const accent = ACCENT_MAP[category.accent];
  const accentText = theme === 'dark' ? accent.darkText : accent.lightText;
  const accentBg = theme === 'dark' ? accent.softBgDark : accent.softBgLight;
  const isExpanded = !category.collapsed;
  const doneCount = Math.max(0, summary.total - summary.open);
  const progressRatio = summary.total > 0 ? doneCount / summary.total : 0;

  const isDraggedSelf = dragPayload?.type === 'category' && dragPayload.id === category.id;
  const canAcceptCategoryDrop =
    dragPayload?.type === 'category' &&
    dragPayload.id !== category.id &&
    !isDescendant(categories, dragPayload.id, category.id);
  const canAcceptTodoDrop = dragPayload?.type === 'todo';

  const handleDragOver = (e: React.DragEvent) => {
    if (!canAcceptCategoryDrop && !canAcceptTodoDrop) return;
    e.preventDefault();
    e.stopPropagation();

    if (dragPayload?.type === 'todo') {
      setDropState('inside');
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(rect.width, 1);
    if (ratio < 0.25) setDropState('before');
    else if (ratio > 0.75) setDropState('after');
    else setDropState('inside');
  };

  const handleDrop = (e: React.DragEvent) => {
    if (!canAcceptCategoryDrop && !canAcceptTodoDrop) return;
    e.preventDefault();
    e.stopPropagation();
    const pos = dropState;
    setDropState('none');

    if (dragPayload?.type === 'todo') {
      onDropTodoOnCategory(category.id);
      return;
    }
    if (dragPayload?.type === 'category' && pos !== 'none') {
      onDropCategoryOnCategory(category.id, pos);
    }
  };

  return (
    <div
      draggable
      {...longPressHandlers}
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
      onDragOver={handleDragOver}
      onDragLeave={() => setDropState('none')}
      onDrop={handleDrop}
      data-testid={`project-row-tile-${category.id}`}
      style={{
        opacity: isDraggedSelf ? 0.35 : 1,
        borderColor:
          dropState === 'inside' || isExpanded
            ? 'var(--border-strong)'
            : undefined,
        backgroundColor: dropState === 'inside' ? 'var(--chrome-soft)' : undefined,
      }}
      className="glass-panel group relative flex min-w-[162px] flex-1 basis-0 items-center gap-1.5 overflow-hidden rounded-2xl px-2.5 py-2.5 transition-all duration-150 hover:bg-[var(--glass-surface-hover)] sm:gap-2 sm:px-3"
    >
      {/* Horizontal reorder drop lines */}
      {dropState === 'before' && (
        <span
          className="pointer-events-none absolute bottom-2 left-0.5 top-2 w-[2.5px] rounded-full"
          style={{ backgroundColor: 'var(--chrome-solid)' }}
        />
      )}
      {dropState === 'after' && (
        <span
          className="pointer-events-none absolute bottom-2 right-0.5 top-2 w-[2.5px] rounded-full"
          style={{ backgroundColor: 'var(--chrome-solid)' }}
        />
      )}

      {/* Drag Grip */}
      <span
        className="hidden h-5 w-3 shrink-0 cursor-grab items-center justify-center text-[var(--text-muted)] opacity-30 transition-opacity active:cursor-grabbing group-hover:opacity-85 sm:flex"
        title="Drag to reorder or drop onto another project"
        aria-hidden="true"
      >
        <PixelGripGlyph />
      </span>

      <button
        type="button"
        onClick={() => onToggleCollapse(category.id)}
        aria-expanded={isExpanded}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg sm:h-7 sm:w-7 sm:rounded-xl"
          style={{ backgroundColor: accentBg, color: accentText }}
          aria-hidden="true"
        >
          <PixelCategoryIcon icon={category.icon} className="h-3.5 w-3.5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="truncate font-display text-[13px] font-semibold tracking-tight sm:text-[14px]"
              style={{ color: 'var(--text-primary)' }}
            >
              {category.name}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums sm:text-[10.5px]">
            <span>{summary.open} pending</span>
          </div>
        </div>

        <ChevronDown
          className={`hidden h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 sm:block ${
            isExpanded ? 'rotate-180 text-[var(--text-primary)]' : ''
          }`}
        />
      </button>

      <button
        ref={menuBtnRef}
        type="button"
        data-no-longpress="true"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((v) => !v);
        }}
        aria-label={`Project options for '${category.name}'`}
        aria-expanded={menuOpen}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] opacity-75 transition-all hover:bg-[var(--glass-surface)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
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
          <span>Edit project</span>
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
          <span>Delete project</span>
        </button>
      </PortalPopover>

      {/* Whisper-thin glanceable completion progress hairline */}
      {summary.total > 0 && doneCount > 0 && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-3.5 right-3.5 h-[2px] overflow-hidden rounded-full bg-[var(--border-hairline)]"
        >
          <span
            className="block h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.round(progressRatio * 100)}%`,
              backgroundColor: accentText,
              opacity: 0.78,
            }}
          />
        </span>
      )}
    </div>
  );
}

function formatDayShortLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function HomeDashboard({
  categories,
  visibleRootCategories,
  todos,
  pastTodos,
  todayTodos,
  yesterdayTodos,
  tomorrowTodos,
  counts,
  theme,
  todayIso,
  searchQuery,
  showCompleted,
  pinnedCategoryIds,
  taskCountsByDate,
  dragPayload,
  onAddTodo,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onOpenContextModal,
  onJumpToDatedFromCard,
  onToggleCategoryCollapse,
  onRequestNewCategory,
  onRequestEditCategory,
  onDeleteCategory,
  onDragStartTodo,
  onDragStartCategory,
  onDragEnd,
  onDropTodoOnRow,
  onDropTodoOnCategory,
  onDropCategoryOnCategory,
}: HomeDashboardProps) {
  const yesterdayIso = addDaysIso(todayIso, -1);
  const tomorrowIso = addDaysIso(todayIso, 1);

  const [addingIn, setAddingIn] = useState<'yesterday' | 'today' | 'tomorrow' | null>(null);
  const [dropDay, setDropDay] = useState<'yesterday' | 'today' | 'tomorrow' | null>(null);
  const [pages, setPages] = useState<{
    today: number;
    yesterday: number;
    tomorrow: number;
    past: number;
  }>({ today: 0, yesterday: 0, tomorrow: 0, past: 0 });

  const accentColor = 'var(--chrome-solid)';
  const accentInk = 'var(--chrome-ink)';

  const todaySlice = paginateItems(todayTodos, pages.today, 3);
  const yesterdaySlice = paginateItems(yesterdayTodos, pages.yesterday, 3);
  const tomorrowSlice = paginateItems(tomorrowTodos, pages.tomorrow, 3);
  const pastSlice = paginateItems(pastTodos, pages.past, 3);

  const expandedProjects = visibleRootCategories.filter((c) => !c.collapsed);
  const todayOpenCount = todayTodos.filter((t) => !t.completed).length;
  const yesterdayOpenCount = yesterdayTodos.filter((t) => !t.completed).length;
  const tomorrowOpenCount = tomorrowTodos.filter((t) => !t.completed).length;
  const earliestPastIso = pastTodos[0]?.dueDate ?? addDaysIso(todayIso, -2);

  const handleDropOnDay = (bucket: 'yesterday' | 'today' | 'tomorrow') => {
    if (dragPayload?.type !== 'todo') return;
    const targetIso =
      bucket === 'yesterday' ? yesterdayIso : bucket === 'tomorrow' ? tomorrowIso : todayIso;
    onUpdateTodo(dragPayload.id, { dueDate: targetIso });
    setDropDay(null);
    onDragEnd();
  };

  return (
    <div data-testid="home-dashboard" className="space-y-3">
      {/* 1. HERO: TODAY (max 3 rows + dot pagination + top-center dock chevron) */}
      <section
        aria-label="Today hero"
        data-testid="hero-today-card"
        onDragOver={(e) => {
          if (dragPayload?.type !== 'todo') return;
          e.preventDefault();
          setDropDay('today');
        }}
        onDragLeave={() => setDropDay(null)}
        onDrop={(e) => {
          if (dragPayload?.type !== 'todo') return;
          e.preventDefault();
          handleDropOnDay('today');
        }}
        style={{
          boxShadow: dropDay === 'today' ? `inset 0 0 0 1.5px ${accentColor}` : undefined,
        }}
        className="glass-panel-strong specular-rim relative rounded-2xl px-3 pb-3 pt-4 transition-shadow duration-150 sm:px-4 sm:pb-3.5 sm:pt-4"
      >
        <TopCardDockHandle
          label="Today"
          testId="dock-today-btn"
          onDock={(e) => {
            const rect = e.currentTarget.closest('section')?.getBoundingClientRect() ?? null;
            onJumpToDatedFromCard(todayIso, rect, 'Today');
          }}
        />

        <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[var(--chrome-soft)] text-[var(--text-primary)]"
              aria-hidden="true"
            >
              <Sun className="h-4 w-4" />
            </span>
            <h2
              className="font-display text-[17px] font-bold tracking-tight sm:text-[18px]"
              style={{ color: 'var(--text-primary)' }}
            >
              Today
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="rounded-lg bg-[var(--glass-inset)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
              {todayOpenCount} pending
            </span>
            <button
              type="button"
              onClick={() => setAddingIn((v) => (v === 'today' ? null : 'today'))}
              aria-label="Quick add task for Today"
              title="Add task for Today"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-primary)] transition-transform hover:bg-[var(--glass-surface-hover)] active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[2.25]" />
            </button>
          </div>
        </div>

        {addingIn === 'today' && (
          <DayQuickInput
            placeholder="Add a task for Today…"
            accentColor={accentColor}
            accentInk={accentInk}
            onSubmitTitle={(title) => {
              onAddTodo({
                title,
                categoryId: null,
                priority: 'none',
                dueDate: todayIso,
              });
              setPages((p) => ({ ...p, today: 0 }));
              setAddingIn(null);
            }}
            onCancel={() => setAddingIn(null)}
          />
        )}

        <div className="space-y-1">
          <AnimatePresence initial={false} mode="popLayout">
            {todaySlice.items.map((todo) => (
              <TodoRow
                key={todo.id}
                todo={todo}
                categories={categories}
                theme={theme}
                dragPayload={dragPayload}
                taskCountsByDate={taskCountsByDate}
                showCategoryHint
                showUncategorizedInbox={false}
                hideDateHint
                onToggleComplete={onToggleTodo}
                onUpdateTodo={onUpdateTodo}
                onDeleteTodo={onDeleteTodo}
                onOpenContextModal={(t, anchor) =>
                  onOpenContextModal({ type: 'todo', todo: t }, anchor)
                }
                onDragStartTodo={(id) => onDragStartTodo(id)}
                onDragEnd={onDragEnd}
                onDropTodoOnRow={onDropTodoOnRow}
              />
            ))}
          </AnimatePresence>

          {todayTodos.length === 0 && addingIn !== 'today' && (
            <button
              type="button"
              onClick={() => setAddingIn('today')}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add task</span>
            </button>
          )}
        </div>

        <DotPager
          page={todaySlice.page}
          totalPages={todaySlice.totalPages}
          theme={theme}
          label="Today"
          onChangePage={(next) => setPages((p) => ({ ...p, today: next }))}
        />
      </section>

      {/* 2. TWO-COLUMN BENTO GRID: YESTERDAY & TOMORROW */}
      <div data-testid="dashboard-day-grid" className="grid grid-cols-2 gap-2 sm:gap-2.5">
        {/* Yesterday Card */}
        <section
          aria-label="Yesterday"
          data-testid="yesterday-card"
          onDragOver={(e) => {
            if (dragPayload?.type !== 'todo') return;
            e.preventDefault();
            setDropDay('yesterday');
          }}
          onDragLeave={() => setDropDay(null)}
          onDrop={(e) => {
            if (dragPayload?.type !== 'todo') return;
            e.preventDefault();
            handleDropOnDay('yesterday');
          }}
          style={{
            boxShadow: dropDay === 'yesterday' ? `inset 0 0 0 1.5px ${accentColor}` : undefined,
          }}
          className="glass-panel specular-rim relative flex flex-col rounded-2xl px-2 pb-2.5 pt-4 transition-shadow duration-150 sm:px-3 sm:pb-3 sm:pt-4"
        >
          <TopCardDockHandle
            label="Yesterday"
            testId="dock-yesterday-btn"
            onDock={(e) => {
              const rect = e.currentTarget.closest('section')?.getBoundingClientRect() ?? null;
              onJumpToDatedFromCard(yesterdayIso, rect, formatDayShortLabel(yesterdayIso));
            }}
          />

          <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg bg-[var(--glass-inset)] text-[var(--text-secondary)]"
                aria-hidden="true"
              >
                <History className="h-3 w-3" />
              </span>
              <h3
                className="truncate font-display text-[13.5px] font-semibold tracking-tight sm:text-[14.5px]"
                style={{ color: 'var(--text-primary)' }}
              >
                Yesterday
              </h3>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <span className="font-mono text-[10.5px] font-medium text-[var(--text-muted)] tabular-nums">
                {yesterdayOpenCount}
              </span>
              <button
                type="button"
                onClick={() => setAddingIn((v) => (v === 'yesterday' ? null : 'yesterday'))}
                aria-label="Add task for Yesterday"
                title="Add task for Yesterday"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {addingIn === 'yesterday' && (
            <DayQuickInput
              placeholder="Yesterday…"
              accentColor={accentColor}
              accentInk={accentInk}
              onSubmitTitle={(title) => {
                onAddTodo({
                  title,
                  categoryId: null,
                  priority: 'none',
                  dueDate: yesterdayIso,
                });
                setPages((p) => ({ ...p, yesterday: 0 }));
                setAddingIn(null);
              }}
              onCancel={() => setAddingIn(null)}
            />
          )}

          <div className="flex-1 space-y-0.5">
            <AnimatePresence initial={false} mode="popLayout">
              {yesterdaySlice.items.map((todo) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  categories={categories}
                  theme={theme}
                  dragPayload={dragPayload}
                  taskCountsByDate={taskCountsByDate}
                  hideDateHint
                  compact
                  onToggleComplete={onToggleTodo}
                  onUpdateTodo={onUpdateTodo}
                  onDeleteTodo={onDeleteTodo}
                  onOpenContextModal={(t, anchor) =>
                    onOpenContextModal({ type: 'todo', todo: t }, anchor)
                  }
                  onDragStartTodo={(id) => onDragStartTodo(id)}
                  onDragEnd={onDragEnd}
                  onDropTodoOnRow={onDropTodoOnRow}
                />
              ))}
            </AnimatePresence>

            {yesterdayTodos.length === 0 && addingIn !== 'yesterday' && (
              <p className="px-1.5 py-2 text-[11px] text-[var(--text-muted)]">None</p>
            )}
          </div>

          <DotPager
            page={yesterdaySlice.page}
            totalPages={yesterdaySlice.totalPages}
            theme={theme}
            label="Yesterday"
            onChangePage={(next) => setPages((p) => ({ ...p, yesterday: next }))}
          />
        </section>

        {/* Tomorrow Card */}
        <section
          aria-label="Tomorrow"
          data-testid="tomorrow-card"
          onDragOver={(e) => {
            if (dragPayload?.type !== 'todo') return;
            e.preventDefault();
            setDropDay('tomorrow');
          }}
          onDragLeave={() => setDropDay(null)}
          onDrop={(e) => {
            if (dragPayload?.type !== 'todo') return;
            e.preventDefault();
            handleDropOnDay('tomorrow');
          }}
          style={{
            boxShadow: dropDay === 'tomorrow' ? `inset 0 0 0 1.5px ${accentColor}` : undefined,
          }}
          className="glass-panel specular-rim relative flex flex-col rounded-2xl px-2 pb-2.5 pt-4 transition-shadow duration-150 sm:px-3 sm:pb-3 sm:pt-4"
        >
          <TopCardDockHandle
            label="Tomorrow"
            testId="dock-tomorrow-btn"
            onDock={(e) => {
              const rect = e.currentTarget.closest('section')?.getBoundingClientRect() ?? null;
              onJumpToDatedFromCard(tomorrowIso, rect, formatDayShortLabel(tomorrowIso));
            }}
          />

          <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-lg bg-[var(--glass-inset)] text-[var(--text-secondary)]"
                aria-hidden="true"
              >
                <Sunrise className="h-3 w-3" />
              </span>
              <h3
                className="truncate font-display text-[13.5px] font-semibold tracking-tight sm:text-[14.5px]"
                style={{ color: 'var(--text-primary)' }}
              >
                Tomorrow
              </h3>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <span className="font-mono text-[10.5px] font-medium text-[var(--text-muted)] tabular-nums">
                {tomorrowOpenCount}
              </span>
              <button
                type="button"
                onClick={() => setAddingIn((v) => (v === 'tomorrow' ? null : 'tomorrow'))}
                aria-label="Add task for Tomorrow"
                title="Add task for Tomorrow"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {addingIn === 'tomorrow' && (
            <DayQuickInput
              placeholder="Tomorrow…"
              accentColor={accentColor}
              accentInk={accentInk}
              onSubmitTitle={(title) => {
                onAddTodo({
                  title,
                  categoryId: null,
                  priority: 'none',
                  dueDate: tomorrowIso,
                });
                setPages((p) => ({ ...p, tomorrow: 0 }));
                setAddingIn(null);
              }}
              onCancel={() => setAddingIn(null)}
            />
          )}

          <div className="flex-1 space-y-0.5">
            <AnimatePresence initial={false} mode="popLayout">
              {tomorrowSlice.items.map((todo) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  categories={categories}
                  theme={theme}
                  dragPayload={dragPayload}
                  taskCountsByDate={taskCountsByDate}
                  hideDateHint
                  compact
                  onToggleComplete={onToggleTodo}
                  onUpdateTodo={onUpdateTodo}
                  onDeleteTodo={onDeleteTodo}
                  onOpenContextModal={(t, anchor) =>
                    onOpenContextModal({ type: 'todo', todo: t }, anchor)
                  }
                  onDragStartTodo={(id) => onDragStartTodo(id)}
                  onDragEnd={onDragEnd}
                  onDropTodoOnRow={onDropTodoOnRow}
                />
              ))}
            </AnimatePresence>

            {tomorrowTodos.length === 0 && addingIn !== 'tomorrow' && (
              <p className="px-1.5 py-2 text-[11px] text-[var(--text-muted)]">None</p>
            )}
          </div>

          <DotPager
            page={tomorrowSlice.page}
            totalPages={tomorrowSlice.totalPages}
            theme={theme}
            label="Tomorrow"
            onChangePage={(next) => setPages((p) => ({ ...p, tomorrow: next }))}
          />
        </section>
      </div>

      {/* 3. SEPARATE PAST DAYS CARD — Calm Monochrome */}
      <section
        aria-label="Past days overdue"
        data-testid="past-days-card"
        className="glass-panel specular-rim relative rounded-2xl px-3 pb-2.5 pt-4 sm:px-3.5 sm:pb-3 sm:pt-4"
        style={{
          borderColor: pastTodos.length > 0 ? 'var(--border-strong)' : undefined,
        }}
      >
        <TopCardDockHandle
          label="Past days"
          testId="dock-past-btn"
          onDock={(e) => {
            const rect = e.currentTarget.closest('section')?.getBoundingClientRect() ?? null;
            onJumpToDatedFromCard(earliestPastIso, rect, formatDayShortLabel(earliestPastIso));
          }}
        />

        <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--chrome-soft)] text-[var(--text-primary)]"
              aria-hidden="true"
            >
              <AlertCircle className="h-3.5 w-3.5" />
            </span>
            <h3
              className="font-display text-[14px] font-semibold tracking-tight sm:text-[15px]"
              style={{ color: 'var(--text-primary)' }}
            >
              Past days
            </h3>
          </div>

          <span className="rounded-lg bg-[var(--glass-inset)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--text-secondary)] tabular-nums">
            {pastTodos.length} pending
          </span>
        </div>

        {pastTodos.length > 0 ? (
          <div className="space-y-1">
            <AnimatePresence initial={false} mode="popLayout">
              {pastSlice.items.map((todo) => (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  categories={categories}
                  theme={theme}
                  dragPayload={dragPayload}
                  taskCountsByDate={taskCountsByDate}
                  showCategoryHint
                  showUncategorizedInbox={false}
                  onToggleComplete={onToggleTodo}
                  onUpdateTodo={onUpdateTodo}
                  onDeleteTodo={onDeleteTodo}
                  onOpenContextModal={(t, anchor) =>
                    onOpenContextModal({ type: 'todo', todo: t }, anchor)
                  }
                  onDragStartTodo={(id) => onDragStartTodo(id)}
                  onDragEnd={onDragEnd}
                  onDropTodoOnRow={onDropTodoOnRow}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <p className="px-1.5 py-1 text-xs text-[var(--text-muted)]">None</p>
        )}

        <DotPager
          page={pastSlice.page}
          totalPages={pastSlice.totalPages}
          theme={theme}
          label="Past days"
          onChangePage={(next) => setPages((p) => ({ ...p, past: next }))}
        />
      </section>

      {/* 4. PROJECTS LISTED UNDER IN ONE ROW */}
      <section aria-label="Projects" data-testid="projects-row-section" className="space-y-2.5 pt-0.5">
        <div className="flex items-center justify-between px-1">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Projects
          </span>
          <button
            type="button"
            onClick={() => onRequestNewCategory(null)}
            aria-label="New project"
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        {visibleRootCategories.length > 0 ? (
          <div
            data-testid="projects-one-row"
            className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5 sm:gap-2.5"
          >
            {visibleRootCategories.map((cat) => (
              <ProjectRowTile
                key={cat.id}
                category={cat}
                categories={categories}
                summary={
                  counts.get(cat.id) ?? {
                    open: 0,
                    total: 0,
                    directOpen: 0,
                    directTotal: 0,
                  }
                }
                theme={theme}
                dragPayload={dragPayload}
                onToggleCollapse={onToggleCategoryCollapse}
                onRequestAddSubcategory={(parentId) => onRequestNewCategory(parentId)}
                onRequestEditCategory={onRequestEditCategory}
                onDeleteCategory={onDeleteCategory}
                onOpenContextModal={(c, anchor) =>
                  onOpenContextModal({ type: 'category', category: c }, anchor)
                }
                onDragStartCategory={onDragStartCategory}
                onDragEnd={onDragEnd}
                onDropTodoOnCategory={onDropTodoOnCategory}
                onDropCategoryOnCategory={onDropCategoryOnCategory}
              />
            ))}
          </div>
        ) : (
          categories.length === 0 && (
            <div className="glass-panel flex flex-col items-center gap-2.5 rounded-2xl px-6 py-7 text-center">
              <PixelEmptyStateArt />
              <p className="text-xs text-[var(--text-muted)]">
                Create a project to organize nested sub-lists and milestones.
              </p>
              <button
                type="button"
                onClick={() => onRequestNewCategory(null)}
                className="flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                style={{ backgroundColor: accentColor, color: accentInk }}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>New project</span>
              </button>
            </div>
          )
        )}

        {/* Expanded Project Trees render cleanly full-width beneath the one-row shelf */}
        {expandedProjects.length > 0 && (
          <div className="space-y-2.5">
            <AnimatePresence initial={false}>
              {expandedProjects.map((cat) => (
                <CategoryNode
                  key={cat.id}
                  category={cat}
                  depth={0}
                  categories={categories}
                  todos={todos}
                  counts={counts}
                  theme={theme}
                  filter="all"
                  searchQuery={searchQuery}
                  showCompleted={showCompleted}
                  todayIso={todayIso}
                  selectedDate={null}
                  pinnedCategoryIds={pinnedCategoryIds}
                  taskCountsByDate={taskCountsByDate}
                  dragPayload={dragPayload}
                  onToggleCollapse={onToggleCategoryCollapse}
                  onRequestAddSubcategory={(parentId) => onRequestNewCategory(parentId)}
                  onRequestEditCategory={onRequestEditCategory}
                  onDeleteCategory={onDeleteCategory}
                  onAddTodoInline={(categoryId, title, priority = 'none') =>
                    onAddTodo({
                      title,
                      categoryId,
                      priority,
                      dueDate: null,
                    })
                  }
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
      </section>
    </div>
  );
}
