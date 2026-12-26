import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  FolderInput,
  FolderPlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Category, DropPosition, Priority, ThemeMode, Todo, TodoCountSummary } from '../types';
import { ACCENT_MAP, PRIORITY_META } from '../constants/themeMeta';
import {
  addDaysIso,
  flattenCategoryTree,
  formatShortDate,
  getTodayIso,
  isDescendant,
  PRIORITY_ORDER,
} from '../utils/workspaceLogic';
import { PixelCategoryIcon, PixelPriorityMark } from './PixelArt';
import { ModernCalendar } from './ModernCalendar';
import type { ContextAnchor } from '../hooks/useLongPressContext';

export type ContextModalTarget =
  | { type: 'todo'; todoId: string; anchor?: ContextAnchor }
  | { type: 'category'; categoryId: string; anchor?: ContextAnchor };

interface ContextActionModalProps {
  target: ContextModalTarget | null;
  categories: Category[];
  todos: Todo[];
  counts: Map<string, TodoCountSummary>;
  theme: ThemeMode;
  taskCountsByDate: Map<string, number>;
  onClose: () => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodo: (
    id: string,
    patch: Partial<Pick<Todo, 'title' | 'priority' | 'dueDate' | 'categoryId'>>
  ) => void;
  onDeleteTodo: (id: string) => void;
  onAddTodo: (payload: {
    title: string;
    categoryId: string | null;
    priority: Priority;
    dueDate: string | null;
  }) => void;
  onToggleCategoryCollapse: (categoryId: string) => void;
  onRequestAddSubcategory: (parentId: string) => void;
  onRequestEditCategory: (category: Category) => void;
  onMoveCategory: (draggedId: string, targetId: string | null, position: DropPosition) => void;
  onDeleteCategory: (categoryId: string) => void;
}

type PillView = 'main' | 'date' | 'move' | 'rename' | 'addTask';

/**
 * Compact floating glassmorphism contextual menu pill anchored right at the
 * right-click / long-press pointer coordinates (no full-screen dark modal).
 */
export function ContextActionModal({
  target,
  categories,
  todos,
  counts,
  theme,
  taskCountsByDate,
  onClose,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onAddTodo,
  onToggleCategoryCollapse,
  onRequestAddSubcategory,
  onRequestEditCategory,
  onMoveCategory,
  onDeleteCategory,
}: ContextActionModalProps) {
  const todayIso = getTodayIso();
  const tomorrowIso = addDaysIso(todayIso, 1);

  const todo = target?.type === 'todo' ? todos.find((t) => t.id === target.todoId) ?? null : null;
  const category =
    target?.type === 'category'
      ? categories.find((c) => c.id === target.categoryId) ?? null
      : null;

  const [view, setView] = useState<PillView>('main');
  const [draftTitle, setDraftTitle] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const pillRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 12, top: 12 });

  useEffect(() => {
    setView('main');
    setNewTaskTitle('');
    if (todo) setDraftTitle(todo.title);
  }, [target?.type, target?.type === 'todo' ? target.todoId : target?.categoryId, todo?.title]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onClose);
    };
  }, [target, onClose]);

  const isOpen = Boolean(target && (todo || category));

  useLayoutEffect(() => {
    if (!isOpen || !target) return;
    const margin = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const anchorX = target.anchor?.x ?? vw / 2 - 118;
    const anchorY = target.anchor?.y ?? vh / 2 - 120;
    const el = pillRef.current;
    const w = el && el.offsetWidth > 0 ? el.offsetWidth : view === 'date' ? 276 : 232;
    const h = el && el.offsetHeight > 0 ? el.offsetHeight : 260;

    let left = anchorX + 6;
    let top = anchorY + 6;
    if (left + w > vw - margin) left = Math.max(margin, vw - w - margin);
    if (top + h > vh - margin) top = Math.max(margin, anchorY - h - 6);
    if (top < margin) top = margin;
    if (left < margin) left = margin;
    setPos({ left, top });
  }, [isOpen, target, view]);

  if (typeof document === 'undefined') return null;

  const accentSolid = 'var(--chrome-solid)';
  const accentInk = 'var(--chrome-ink)';
  const dangerColor = 'var(--text-secondary)';
  const flatCats = flattenCategoryTree(categories);

  const isFocused = todo ? todo.priority === 'high' || todo.priority === 'urgent' : false;
  const dueText = todo ? formatShortDate(todo.dueDate, todayIso) : '';
  const assignedCat = todo ? categories.find((c) => c.id === todo.categoryId) ?? null : null;
  const catSummary = category
    ? counts.get(category.id) ?? { open: 0, total: 0, directOpen: 0, directTotal: 0 }
    : null;
  const catAccent = category ? ACCENT_MAP[category.accent] : null;
  const catAccentText = catAccent ? (theme === 'dark' ? catAccent.darkText : catAccent.lightText) : '';
  const catAccentBg = catAccent ? (theme === 'dark' ? catAccent.softBgDark : catAccent.softBgLight) : '';

  const pMeta = todo ? PRIORITY_META[todo.priority] : null;
  const pColor = pMeta ? (theme === 'dark' ? pMeta.colorDark : pMeta.colorLight) : '';

  const saveRename = () => {
    if (!todo) return;
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== todo.title) {
      onUpdateTodo(todo.id, { title: trimmed });
    }
    onClose();
  };

  const submitNewTask = () => {
    if (!category) return;
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    onAddTodo({
      title: trimmed,
      categoryId: category.id,
      priority: 'none',
      dueDate: null,
    });
    setNewTaskTitle('');
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Transparent click-outside layer — zero backdrop dimming */}
          <div
            aria-hidden="true"
            onClick={onClose}
            onContextMenu={(e) => {
              e.preventDefault();
              onClose();
            }}
            className="fixed inset-0 z-40"
          />

          <motion.div
            ref={pillRef}
            role="menu"
            aria-label={todo ? 'Task context menu' : 'Category context menu'}
            data-testid="context-menu-pill"
            initial={{ opacity: 0, scale: 0.92, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 2 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            style={{
              left: pos.left,
              top: pos.top,
              transformOrigin: 'top left',
            }}
            className={`glass-popover specular-rim fixed z-50 rounded-2xl ${
              view === 'date' ? 'w-auto' : 'w-[232px] p-1.5'
            }`}
          >
            {/* ==================== TODO MENU PILL ==================== */}
            {todo && view === 'main' && (
              <div className="space-y-0.5">
                {/* Focus / Unfocus Toggle */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onUpdateTodo(todo.id, { priority: isFocused ? 'none' : 'high' });
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold transition-colors hover:bg-[var(--glass-surface-hover)]"
                  style={{
                    color: isFocused ? 'var(--text-primary)' : 'var(--text-secondary)',
                    backgroundColor: isFocused ? 'var(--chrome-soft)' : 'transparent',
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Flame className="h-3.5 w-3.5 shrink-0" />
                    <span>{isFocused ? 'Unfocus' : 'Focus'}</span>
                  </span>
                  <span className="font-mono text-[10px] font-medium uppercase opacity-65">
                    {isFocused ? 'On' : 'Off'}
                  </span>
                </button>

                {/* Complete / Reopen */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleTodo(todo.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>{todo.completed ? 'Reopen task' : 'Complete'}</span>
                </button>

                {/* Compact 5-Level Priority Row */}
                <div className="px-2 py-1.5">
                  <div className="mb-1 flex items-center justify-between px-0.5">
                    <span className="font-mono text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Priority
                    </span>
                    <span className="font-mono text-[9.5px] font-medium" style={{ color: pColor }}>
                      {pMeta?.short}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {PRIORITY_ORDER.map((lvl) => {
                      const meta = PRIORITY_META[lvl];
                      const col = theme === 'dark' ? meta.colorDark : meta.colorLight;
                      const active = todo.priority === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => {
                            onUpdateTodo(todo.id, { priority: lvl });
                            onClose();
                          }}
                          aria-label={`Set priority ${meta.label}`}
                          title={meta.label}
                          className="flex h-7 items-center justify-center rounded-lg border transition-all active:scale-95"
                          style={{
                            borderColor: active ? col : 'var(--border-hairline)',
                            backgroundColor: active
                              ? theme === 'dark'
                                ? 'rgba(255, 255, 255, 0.08)'
                                : 'rgba(20, 24, 34, 0.08)'
                              : 'transparent',
                          }}
                        >
                          <PixelPriorityMark priority={lvl} color={col} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="my-1 h-px bg-[var(--border-hairline)]" />

                {/* Quick Schedule + Calendar trigger */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setView('date')}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Schedule</span>
                  </span>
                  <span className="flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                    <span>{dueText || 'None'}</span>
                    <ChevronRight className="h-3 w-3" />
                  </span>
                </button>

                {/* Move to Category */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setView('move')}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <span className="flex shrink-0 items-center gap-2">
                    <FolderInput className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Move</span>
                  </span>
                  <span className="flex min-w-0 items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
                    <span className="truncate">{assignedCat ? assignedCat.name : 'Inbox'}</span>
                    <ChevronRight className="h-3 w-3 shrink-0" />
                  </span>
                </button>

                {/* Rename */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDraftTitle(todo.title);
                    setView('rename');
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Rename</span>
                </button>

                <div className="my-1 h-px bg-[var(--border-hairline)]" />

                {/* Delete */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDeleteTodo(todo.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors hover:bg-[var(--chrome-soft)]"
                  style={{ color: dangerColor }}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              </div>
            )}

            {/* Todo Rename Subview */}
            {todo && view === 'rename' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  saveRename();
                }}
                className="space-y-2 p-1"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setView('main')}
                    aria-label="Back"
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Rename task
                  </span>
                </div>
                <input
                  autoFocus
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="glass-inset w-full rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-7 rounded-lg px-2.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-7 rounded-lg px-3 text-[11px] font-semibold"
                    style={{ backgroundColor: accentSolid, color: accentInk }}
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Todo Schedule Subview */}
            {todo && view === 'date' && (
              <div>
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setView('main')}
                      aria-label="Back"
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                      Schedule
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTodo(todo.id, { dueDate: todayIso });
                        onClose();
                      }}
                      className="rounded-md bg-[var(--glass-inset)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTodo(todo.id, { dueDate: tomorrowIso });
                        onClose();
                      }}
                      className="rounded-md bg-[var(--glass-inset)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Tmrw
                    </button>
                  </div>
                </div>
                <ModernCalendar
                  selectedDate={todo.dueDate}
                  todayIso={todayIso}
                  theme={theme}
                  taskCountsByDate={taskCountsByDate}
                  allowClear
                  onSelect={(iso) => {
                    onUpdateTodo(todo.id, { dueDate: iso });
                    onClose();
                  }}
                />
              </div>
            )}

            {/* Todo Move Subview */}
            {todo && view === 'move' && (
              <div>
                <div className="mb-1 flex items-center gap-1 border-b border-[var(--border-hairline)] px-1 pb-1.5">
                  <button
                    type="button"
                    onClick={() => setView('main')}
                    aria-label="Back"
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    Move to
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateTodo(todo.id, { categoryId: null });
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium hover:bg-[var(--glass-surface-hover)]"
                  style={{
                    color: todo.categoryId === null ? 'var(--text-primary)' : 'var(--text-secondary)',
                    backgroundColor:
                      todo.categoryId === null ? 'var(--chrome-soft)' : 'transparent',
                  }}
                >
                  <span>Today (no group)</span>
                </button>
                {flatCats.length > 0 && <div className="my-1 h-px bg-[var(--border-hairline)]" />}
                <div className="max-h-48 space-y-0.5 overflow-y-auto">
                  {flatCats.map((opt) => {
                    const accent = ACCENT_MAP[opt.accent];
                    const active = todo.categoryId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onUpdateTodo(todo.id, { categoryId: opt.id });
                          onClose();
                        }}
                        className="flex w-full items-center gap-2 rounded-xl py-1.5 pr-2.5 text-left text-xs font-medium hover:bg-[var(--glass-surface-hover)]"
                        style={{
                          paddingLeft: `${10 + opt.depth * 10}px`,
                          color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                          backgroundColor: active ? 'var(--chrome-soft)' : 'transparent',
                        }}
                      >
                        <PixelCategoryIcon
                          icon={opt.icon}
                          className="h-3 w-3 shrink-0"
                          color={theme === 'dark' ? accent.darkText : accent.lightText}
                        />
                        <span className="truncate">{opt.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ==================== CATEGORY / SUBCATEGORY MENU PILL ==================== */}
            {category && view === 'main' && (
              <div className="space-y-0.5">
                {/* Tiny Identity Strip */}
                <div className="mb-1 flex items-center gap-2 px-2 py-1">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: catAccentBg, color: catAccentText }}
                    aria-hidden="true"
                  >
                    <PixelCategoryIcon icon={category.icon} className="h-3 w-3" />
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate font-display text-xs font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {category.name}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {catSummary?.open ?? 0}
                  </span>
                </div>

                <div className="my-1 h-px bg-[var(--border-hairline)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setView('addTask')}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" style={{ color: accentSolid }} />
                  <span>Add task</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRequestAddSubcategory(category.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <FolderPlus className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Add subcategory</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onRequestEditCategory(category);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  <span>Edit details</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onToggleCategoryCollapse(category.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
                      category.collapsed ? '' : 'rotate-90'
                    }`}
                  />
                  <span>{category.collapsed ? 'Expand' : 'Collapse'}</span>
                </button>

                {category.parentId && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onMoveCategory(category.id, null, 'inside');
                      onClose();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Move to top</span>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setView('move')}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  <span className="flex items-center gap-2">
                    <FolderInput className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span>Move inside</span>
                  </span>
                  <ChevronRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                </button>

                <div className="my-1 h-px bg-[var(--border-hairline)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDeleteCategory(category.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors hover:bg-[var(--chrome-soft)]"
                  style={{ color: dangerColor }}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Delete {category.parentId ? 'subcategory' : 'project'}</span>
                </button>
              </div>
            )}

            {/* Category Inline Add Task Subview */}
            {category && view === 'addTask' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitNewTask();
                }}
                className="space-y-2 p-1"
              >
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setView('main')}
                    aria-label="Back"
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="truncate font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Add to {category.name}
                  </span>
                </div>
                <input
                  autoFocus
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Task title…"
                  className="glass-inset w-full rounded-xl px-2.5 py-1.5 text-xs font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-7 rounded-lg px-2.5 text-[11px] text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-7 rounded-lg px-3 text-[11px] font-semibold"
                    style={{ backgroundColor: accentSolid, color: accentInk }}
                  >
                    Add
                  </button>
                </div>
              </form>
            )}

            {/* Category Move Parent Subview */}
            {category && view === 'move' && (
              <div>
                <div className="mb-1 flex items-center gap-1 border-b border-[var(--border-hairline)] px-1 pb-1.5">
                  <button
                    type="button"
                    onClick={() => setView('main')}
                    aria-label="Back"
                    className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    Move inside
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onMoveCategory(category.id, null, 'inside');
                    onClose();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-medium hover:bg-[var(--glass-surface-hover)]"
                  style={{
                    color: category.parentId === null ? 'var(--text-primary)' : 'var(--text-secondary)',
                    backgroundColor:
                      category.parentId === null ? 'var(--chrome-soft)' : 'transparent',
                  }}
                >
                  <span>Top level (project)</span>
                </button>
                <div className="my-1 h-px bg-[var(--border-hairline)]" />
                <div className="max-h-48 space-y-0.5 overflow-y-auto">
                  {flatCats
                    .filter(
                      (opt) =>
                        opt.id !== category.id && !isDescendant(categories, category.id, opt.id)
                    )
                    .map((opt) => {
                      const accent = ACCENT_MAP[opt.accent];
                      const active = category.parentId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onMoveCategory(category.id, opt.id, 'inside');
                            onClose();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl py-1.5 pr-2.5 text-left text-xs font-medium hover:bg-[var(--glass-surface-hover)]"
                          style={{
                            paddingLeft: `${10 + opt.depth * 10}px`,
                            color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                            backgroundColor: active ? 'var(--chrome-soft)' : 'transparent',
                          }}
                        >
                          <PixelCategoryIcon
                            icon={opt.icon}
                            className="h-3 w-3 shrink-0"
                            color={theme === 'dark' ? accent.darkText : accent.lightText}
                          />
                          <span className="truncate">{opt.name}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}
