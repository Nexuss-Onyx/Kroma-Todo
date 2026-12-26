import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  FolderInput,
  Inbox,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { Category, DragPayload, Priority, ThemeMode, Todo } from '../types';
import { ACCENT_MAP, PRIORITY_META } from '../constants/themeMeta';
import {
  classifyDueDate,
  flattenCategoryTree,
  formatShortDate,
  getTodayIso,
  PRIORITY_ORDER,
} from '../utils/workspaceLogic';
import {
  PixelCategoryIcon,
  PixelCheckGlyph,
  PixelGripGlyph,
  PixelPriorityMark,
  PixelSparkBurst,
} from './PixelArt';
import { ModernCalendar } from './ModernCalendar';
import { PortalPopover } from './PortalPopover';
import { useLongPressContext, type ContextAnchor } from '../hooks/useLongPressContext';

interface TodoRowProps {
  todo: Todo;
  categories: Category[];
  theme: ThemeMode;
  dragPayload: DragPayload | null;
  taskCountsByDate?: Map<string, number>;
  showCategoryHint?: boolean;
  showUncategorizedInbox?: boolean;
  hideDateHint?: boolean;
  compact?: boolean;
  onToggleComplete: (id: string) => void;
  onUpdateTodo: (
    id: string,
    patch: Partial<Pick<Todo, 'title' | 'priority' | 'dueDate' | 'categoryId'>>
  ) => void;
  onDeleteTodo: (id: string) => void;
  onOpenContextModal?: (todo: Todo, anchor: ContextAnchor) => void;
  onDragStartTodo: (id: string) => void;
  onDragEnd: () => void;
  onDropTodoOnRow: (
    targetTodoId: string,
    targetCategoryId: string | null,
    position: 'before' | 'after'
  ) => void;
}

type MenuView = 'main' | 'date' | 'category';

export function TodoRow({
  todo,
  categories,
  theme,
  dragPayload,
  taskCountsByDate,
  showCategoryHint = false,
  showUncategorizedInbox = true,
  hideDateHint = false,
  compact = false,
  onToggleComplete,
  onUpdateTodo,
  onDeleteTodo,
  onOpenContextModal,
  onDragStartTodo,
  onDragEnd,
  onDropTodoOnRow,
}: TodoRowProps) {
  const todayIso = getTodayIso();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(todo.title);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<MenuView>('main');
  const [dropPos, setDropPos] = useState<'before' | 'after' | null>(null);
  const [bursting, setBursting] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
    };
  }, []);

  const dueBucket = classifyDueDate(todo.dueDate, todayIso);
  const dueText = formatShortDate(todo.dueDate, todayIso);
  const pMeta = PRIORITY_META[todo.priority];
  const pColor = theme === 'dark' ? pMeta.colorDark : pMeta.colorLight;
  const flatCats = flattenCategoryTree(categories);
  const assignedCat = categories.find((c) => c.id === todo.categoryId) ?? null;
  const isFocused = todo.priority === 'high' || todo.priority === 'urgent';

  useEffect(() => {
    setDraftTitle(todo.title);
  }, [todo.title]);

  useEffect(() => {
    if (editing) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editing]);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
  }, []);

  const longPressHandlers = useLongPressContext((anchor) => {
    if (!editing) {
      closeMenu();
      onOpenContextModal?.(todo, anchor);
    }
  });

  useEffect(() => {
    if (!menuOpen) {
      setMenuView('main');
    }
  }, [menuOpen]);

  const commitEdit = () => {
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== todo.title) {
      onUpdateTodo(todo.id, { title: trimmed });
    } else {
      setDraftTitle(todo.title);
    }
    setEditing(false);
  };

  const isDraggedSelf = dragPayload?.type === 'todo' && dragPayload.id === todo.id;

  const dueColor = (() => {
    if (todo.completed) return 'var(--text-muted)';
    if (dueBucket === 'overdue' || dueBucket === 'today') return 'var(--text-primary)';
    return 'var(--text-muted)';
  })();

  const accentSolid = 'var(--chrome-solid)';
  const dangerText = 'var(--text-secondary)';
  const focusAccent =
    todo.priority === 'urgent'
      ? theme === 'dark'
        ? '#f4f4f5'
        : '#111317'
      : theme === 'dark'
      ? '#b9bec8'
      : '#3f444f';
  const isFocusedActive = isFocused && !todo.completed;
  const focusedSurface = isFocusedActive
    ? theme === 'dark'
      ? todo.priority === 'urgent'
        ? 'rgba(255, 255, 255, 0.06)'
        : 'rgba(255, 255, 255, 0.038)'
      : todo.priority === 'urgent'
      ? 'rgba(18, 20, 24, 0.065)'
      : 'rgba(18, 20, 24, 0.042)'
    : undefined;
  const focusedBorder = isFocusedActive
    ? theme === 'dark'
      ? todo.priority === 'urgent'
        ? 'rgba(255, 255, 255, 0.22)'
        : 'rgba(255, 255, 255, 0.14)'
      : todo.priority === 'urgent'
      ? 'rgba(18, 20, 24, 0.24)'
      : 'rgba(18, 20, 24, 0.14)'
    : 'transparent';

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: isDraggedSelf ? 0.35 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
      draggable={!editing && !menuOpen}
      onDragStart={(e) => {
        if (editing || menuOpen) return;
        const dt = (e as unknown as React.DragEvent).dataTransfer;
        if (dt) {
          dt.effectAllowed = 'move';
          dt.setData('text/plain', JSON.stringify({ type: 'todo', id: todo.id }));
        }
        onDragStartTodo(todo.id);
      }}
      onDragEnd={() => {
        setDropPos(null);
        onDragEnd();
      }}
      onDragOver={(e) => {
        if (dragPayload?.type !== 'todo' || dragPayload.id === todo.id) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        setDropPos(e.clientY < mid ? 'before' : 'after');
      }}
      onDragLeave={() => setDropPos(null)}
      onDrop={(e) => {
        if (dragPayload?.type !== 'todo' || dragPayload.id === todo.id) return;
        e.preventDefault();
        e.stopPropagation();
        const pos = dropPos ?? 'after';
        setDropPos(null);
        onDropTodoOnRow(todo.id, todo.categoryId, pos);
      }}
      data-testid={`todo-row-${todo.id}`}
      data-focused={isFocusedActive ? 'true' : 'false'}
      style={{
        backgroundColor: focusedSurface,
        borderColor: focusedBorder,
      }}
      {...longPressHandlers}
      className={`group relative flex items-start gap-2 rounded-xl border py-1.5 pr-1.5 transition-all duration-150 hover:bg-[var(--glass-surface-hover)] ${
        isFocusedActive ? 'pl-2.5' : 'pl-1.5'
      } ${compact ? 'min-h-[30px] sm:min-h-[32px]' : 'min-h-[32px]'}`}
    >
      {/* Focus State Left Accent Bar */}
      {isFocusedActive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1.5 left-[2px] top-1.5 w-[2px] rounded-full opacity-90"
          style={{ backgroundColor: focusAccent }}
        />
      )}

      {/* Hairline Drop Indicators */}
      {dropPos === 'before' && (
        <span
          className="pointer-events-none absolute -top-px left-3 right-3 h-[2px] rounded-full"
          style={{ backgroundColor: accentSolid }}
        />
      )}
      {dropPos === 'after' && (
        <span
          className="pointer-events-none absolute -bottom-px left-3 right-3 h-[2px] rounded-full"
          style={{ backgroundColor: accentSolid }}
        />
      )}

      {/* Hover-Only Subtle Drag Grip in Outer Gutter (never pushes checkbox out of alignment!) */}
      <span
        className="pointer-events-none absolute -left-2.5 top-2 hidden h-3 w-2.5 items-center justify-center text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-65 sm:flex"
        title="Drag to reorder or move"
        aria-hidden="true"
      >
        <PixelGripGlyph className="h-2.5 w-2.5" />
      </span>

      {/* Delicate 13px Checkbox (smaller than 24px Project icons) with generous touch target */}
      <button
        type="button"
        data-no-longpress="true"
        onClick={() => {
          if (!todo.completed) {
            if (burstTimerRef.current) clearTimeout(burstTimerRef.current);
            setBursting(true);
            burstTimerRef.current = setTimeout(() => setBursting(false), 450);
          }
          onToggleComplete(todo.id);
        }}
        aria-label={todo.completed ? `Mark '${todo.title}' incomplete` : `Complete '${todo.title}'`}
        aria-pressed={todo.completed}
        className="relative mt-[3.5px] flex h-[13px] w-[13px] shrink-0 items-center justify-center rounded-[4px] border transition-all duration-150 before:absolute before:-inset-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] active:scale-90"
        style={{
          borderColor: todo.completed
            ? theme === 'dark'
              ? 'rgba(255, 255, 255, 0.36)'
              : 'rgba(18, 20, 24, 0.42)'
            : isFocusedActive
            ? focusAccent
            : 'var(--border-strong)',
          backgroundColor: todo.completed
            ? theme === 'dark'
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(18, 20, 24, 0.11)'
            : 'transparent',
          boxShadow:
            isFocusedActive && !todo.completed
              ? `0 0 0 2px ${
                  theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(18, 20, 24, 0.08)'
                }`
              : undefined,
        }}
      >
        <PixelSparkBurst active={bursting} theme={theme} />
        <AnimatePresence>
          {todo.completed && (
            <motion.span
              initial={{ scale: 0, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 26 }}
              className="flex items-center justify-center"
            >
              <PixelCheckGlyph
                className="h-2.5 w-2.5"
                color="var(--text-primary)"
              />
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {/* Title + Subtle Metadata */}
      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              commitEdit();
            }}
            className="flex items-center gap-1.5"
          >
            <label htmlFor={`edit-${todo.id}`} className="sr-only">
              Edit task title
            </label>
            <input
              id={`edit-${todo.id}`}
              ref={editInputRef}
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDraftTitle(todo.title);
                  setEditing(false);
                }
              }}
              onBlur={commitEdit}
              className="glass-inset w-full rounded-lg px-2 py-1 text-sm font-medium focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <button
              type="submit"
              aria-label={`Save '${draftTitle}'`}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--chrome-solid)', color: 'var(--chrome-ink)' }}
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Cancel edit"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setDraftTitle(todo.title);
                setEditing(false);
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span
              onDoubleClick={() => setEditing(true)}
              className={`min-w-0 flex-1 basis-[155px] break-words leading-snug transition-opacity duration-150 ${
                compact
                  ? 'text-[12px] sm:text-[12.5px]'
                  : 'text-[13px] sm:text-[13.5px]'
              } ${
                isFocusedActive ? 'font-semibold' : 'font-medium'
              } ${todo.completed ? 'line-through opacity-50' : ''}`}
              style={{ color: 'var(--text-primary)' }}
              title="Double-click to rename"
            >
              {todo.title}
            </span>

            {((showCategoryHint && (assignedCat || showUncategorizedInbox)) ||
              (!hideDateHint && dueText) ||
              todo.priority !== 'none') && (
              <span className="inline-flex shrink-0 items-center gap-1.5 sm:ml-auto">
                {showCategoryHint && (assignedCat || showUncategorizedInbox) && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-[var(--text-muted)] whitespace-nowrap">
                    {assignedCat ? (
                      <>
                        <PixelCategoryIcon
                          icon={assignedCat.icon}
                          className="h-2.5 w-2.5 shrink-0"
                          color={
                            theme === 'dark'
                              ? ACCENT_MAP[assignedCat.accent].darkText
                              : ACCENT_MAP[assignedCat.accent].lightText
                          }
                        />
                        <span className="max-w-[84px] truncate">{assignedCat.name}</span>
                      </>
                    ) : (
                      <>
                        <Inbox
                          className="h-2.5 w-2.5 shrink-0 opacity-75"
                          style={{ color: accentSolid }}
                        />
                        <span>Inbox</span>
                      </>
                    )}
                  </span>
                )}
                {!hideDateHint && dueText && (
                  <span
                    className="font-mono text-[10px] font-medium whitespace-nowrap tabular-nums opacity-85"
                    style={{ color: dueColor }}
                  >
                    {dueText}
                  </span>
                )}
                {todo.priority !== 'none' && (
                  <span
                    className="inline-flex items-center justify-center"
                    title={pMeta.label}
                    aria-label={`Priority: ${pMeta.label}`}
                  >
                    <PixelPriorityMark priority={todo.priority} color={pColor} />
                  </span>
                )}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Single Minimal 3-Dots Pill Trigger */}
      {!editing && (
        <button
          ref={menuBtnRef}
          type="button"
          data-no-longpress="true"
          onClick={() => {
            setMenuView('main');
            setMenuOpen((v) => !v);
          }}
          aria-label={`Task actions for '${todo.title}'`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          data-testid={`todo-menu-btn-${todo.id}`}
          className={`mt-[1px] flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border transition-all duration-150 active:scale-90 ${
            menuOpen
              ? 'border-[var(--border-strong)] bg-[var(--glass-surface-strong)] text-[var(--text-primary)] opacity-100'
              : 'border-[var(--border-hairline)] bg-[var(--glass-inset)] text-[var(--text-muted)] opacity-75 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] hover:opacity-100 sm:opacity-45 sm:group-hover:opacity-100 sm:focus-visible:opacity-100'
          }`}
        >
          <MoreHorizontal className="h-3 w-3" />
        </button>
      )}

      {/* Unclipped Portaled 3-Dots Pill Menu */}
      <PortalPopover
        open={menuOpen}
        anchorRef={menuBtnRef}
        onClose={closeMenu}
        align="right"
        className={menuView === 'date' ? 'w-auto' : 'w-[228px] p-1.5'}
      >
        {menuView === 'main' && (
          <div role="menu" aria-label="Task options" className="space-y-0.5">
            {/* Focus / Unfocus Toggle */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onUpdateTodo(todo.id, { priority: isFocused ? 'none' : 'high' });
                closeMenu();
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-semibold transition-colors hover:bg-[var(--glass-surface-hover)]"
              style={{
                color: isFocused ? 'var(--text-primary)' : 'var(--text-secondary)',
                backgroundColor: isFocused ? 'var(--chrome-soft)' : 'transparent',
              }}
            >
              <span className="flex items-center gap-2">
                <Flame className="h-3.5 w-3.5 shrink-0" />
                <span>{isFocused ? 'Unfocus' : 'Focus'}</span>
              </span>
              <span className="font-mono text-[10px] font-medium uppercase tracking-wide opacity-65">
                {isFocused ? 'On' : 'Off'}
              </span>
            </button>

            {/* Compact Priority Picker Row */}
            <div className="px-2 py-1.5">
              <div className="mb-1.5 flex items-center justify-between px-0.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Priority
                </span>
                <span
                  className="font-mono text-[10px] font-medium"
                  style={{ color: pColor }}
                >
                  {pMeta.short}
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
                      }}
                      aria-label={`Set priority ${meta.label}`}
                      aria-pressed={active}
                      title={meta.label}
                      className="flex h-8 items-center justify-center rounded-lg border transition-all active:scale-95"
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

            {/* Date Picker Trigger */}
            <button
              type="button"
              role="menuitem"
              onClick={() => setMenuView('date')}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
            >
              <span className="flex items-center gap-2">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Date</span>
              </span>
              <span className="flex items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)]">
                <span style={{ color: dueText ? dueColor : undefined }}>
                  {dueText || 'None'}
                </span>
                <ChevronRight className="h-3 w-3" />
              </span>
            </button>

            {/* Category Picker Trigger */}
            <button
              type="button"
              role="menuitem"
              onClick={() => setMenuView('category')}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
            >
              <span className="flex shrink-0 items-center gap-2">
                <FolderInput className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Category</span>
              </span>
              <span className="flex min-w-0 items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)]">
                <span className="truncate">{assignedCat ? assignedCat.name : 'Today'}</span>
                <ChevronRight className="h-3 w-3 shrink-0" />
              </span>
            </button>

            {/* Edit Title */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                setEditing(true);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
            >
              <Pencil className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
              <span>Edit</span>
            </button>

            <div className="my-1 h-px bg-[var(--border-hairline)]" />

            {/* Delete */}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeMenu();
                onDeleteTodo(todo.id);
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              style={{ color: dangerText }}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span>Delete</span>
            </button>
          </div>
        )}

        {menuView === 'date' && (
          <div>
            <div className="flex items-center gap-1.5 border-b border-[var(--border-hairline)] px-2.5 py-2">
              <button
                type="button"
                onClick={() => setMenuView('main')}
                aria-label="Back to task actions"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                Due date
              </span>
            </div>
            <ModernCalendar
              selectedDate={todo.dueDate}
              todayIso={todayIso}
              theme={theme}
              taskCountsByDate={taskCountsByDate}
              allowClear
              onSelect={(iso) => {
                onUpdateTodo(todo.id, { dueDate: iso });
                closeMenu();
              }}
            />
          </div>
        )}

        {menuView === 'category' && (
          <div>
            <div className="mb-1 flex items-center gap-1.5 border-b border-[var(--border-hairline)] px-1 pb-1.5">
              <button
                type="button"
                onClick={() => setMenuView('main')}
                aria-label="Back to task actions"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                Move to category
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateTodo(todo.id, { categoryId: null });
                closeMenu();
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
            <div className="max-h-52 space-y-0.5 overflow-y-auto">
              {flatCats.map((opt) => {
                const accent = ACCENT_MAP[opt.accent];
                const active = todo.categoryId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onUpdateTodo(todo.id, { categoryId: opt.id });
                      closeMenu();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl py-1.5 pr-2.5 text-left text-xs font-medium hover:bg-[var(--glass-surface-hover)]"
                    style={{
                      paddingLeft: `${10 + opt.depth * 12}px`,
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      backgroundColor: active ? 'var(--chrome-soft)' : 'transparent',
                    }}
                  >
                    <PixelCategoryIcon
                      icon={opt.icon}
                      color={theme === 'dark' ? accent.darkText : accent.lightText}
                    />
                    <span className="truncate">{opt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </PortalPopover>
    </motion.div>
  );
}
