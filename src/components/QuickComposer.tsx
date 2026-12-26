import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Flag, Folder, Plus, X } from 'lucide-react';
import type { Category, Priority, ThemeMode } from '../types';
import { ACCENT_MAP, PRIORITY_META } from '../constants/themeMeta';
import {
  PRIORITY_ORDER,
  flattenCategoryTree,
  formatShortDate,
  getTodayIso,
} from '../utils/workspaceLogic';
import { PixelCategoryIcon, PixelPriorityMark } from './PixelArt';
import { ModernCalendar } from './ModernCalendar';

interface QuickComposerProps {
  categories: Category[];
  theme: ThemeMode;
  defaultCategoryId?: string | null;
  defaultDueDate?: string | null;
  defaultPriority?: Priority;
  autoFocus?: boolean;
  onClose?: () => void;
  taskCountsByDate?: Map<string, number>;
  onAddTodo: (payload: {
    title: string;
    categoryId: string | null;
    priority: Priority;
    dueDate: string | null;
  }) => void;
}

type OpenMenu = 'none' | 'category' | 'date' | 'priority';

export function QuickComposer({
  categories,
  theme,
  defaultCategoryId = null,
  defaultDueDate,
  defaultPriority = 'none',
  autoFocus = false,
  onClose,
  taskCountsByDate,
  onAddTodo,
}: QuickComposerProps) {
  const todayIso = getTodayIso();
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(defaultCategoryId);
  const [dueDate, setDueDate] = useState<string | null>(
    defaultDueDate !== undefined ? defaultDueDate : todayIso
  );
  const [priority, setPriority] = useState<Priority>(defaultPriority);
  const [openMenu, setOpenMenu] = useState<OpenMenu>('none');
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) {
      const id = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [autoFocus]);

  useEffect(() => {
    if (defaultDueDate !== undefined && defaultDueDate !== null) {
      setDueDate(defaultDueDate);
    }
  }, [defaultDueDate]);

  useEffect(() => {
    setPriority(defaultPriority);
  }, [defaultPriority]);

  const flatCategories = flattenCategoryTree(categories);
  const selectedCategory = categories.find((c) => c.id === categoryId) ?? null;

  useEffect(() => {
    if (categoryId && !categories.some((c) => c.id === categoryId)) {
      setCategoryId(null);
    }
  }, [categories, categoryId]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenu !== 'none') {
          setOpenMenu('none');
        } else if (onClose) {
          onClose();
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Enter a task title first');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    onAddTodo({
      title: trimmed,
      categoryId,
      priority,
      dueDate,
    });
    setTitle('');
    setOpenMenu('none');
    inputRef.current?.focus();
  };

  const priorityColor =
    theme === 'dark' ? PRIORITY_META[priority].colorDark : PRIORITY_META[priority].colorLight;

  return (
    <div ref={containerRef} className="relative z-20">
      <form
        onSubmit={handleSubmit}
        className="glass-panel-strong relative rounded-2xl p-2 transition-shadow duration-200 focus-within:ring-1 focus-within:ring-[var(--border-strong)]"
      >
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 pl-2 pr-1">
            <span
              className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border border-dashed"
              style={{ borderColor: 'var(--border-strong)' }}
              aria-hidden="true"
            >
              <span
                className="h-1.5 w-1.5 rounded-[1px]"
                style={{ backgroundColor: 'var(--text-primary)' }}
              />
            </span>
            <label htmlFor="quick-todo-input" className="sr-only">
              New task title
            </label>
            <input
              id="quick-todo-input"
              ref={inputRef}
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Add a task — press Enter to drop in"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[14.5px] font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close composer"
                title="Close"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] active:scale-95"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex w-full items-center justify-between gap-1 border-t border-[var(--border-hairline)] pt-2 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
            <div className="flex items-center gap-0.5 sm:gap-1">
              {/* Category Picker Trigger */}
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'category' ? 'none' : 'category')}
                aria-label={`Select category: ${selectedCategory ? selectedCategory.name : 'No group'}`}
                aria-expanded={openMenu === 'category'}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--glass-surface-hover)]"
                style={{
                  color: selectedCategory
                    ? theme === 'dark'
                      ? ACCENT_MAP[selectedCategory.accent].darkText
                      : ACCENT_MAP[selectedCategory.accent].lightText
                    : 'var(--text-secondary)',
                  backgroundColor:
                    openMenu === 'category' ? 'var(--glass-surface-hover)' : 'transparent',
                }}
              >
                {selectedCategory ? (
                  <PixelCategoryIcon
                    icon={selectedCategory.icon}
                    color={
                      theme === 'dark'
                        ? ACCENT_MAP[selectedCategory.accent].darkText
                        : ACCENT_MAP[selectedCategory.accent].lightText
                    }
                  />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 opacity-75" />
                )}
                <span className="max-w-[92px] truncate">
                  {selectedCategory ? selectedCategory.name : 'No group'}
                </span>
              </button>

              {/* Due Date Trigger */}
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'date' ? 'none' : 'date')}
                aria-label={`Due date: ${dueDate ? formatShortDate(dueDate, todayIso) : 'None'}`}
                aria-expanded={openMenu === 'date'}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 font-mono text-[11px] font-medium whitespace-nowrap tabular-nums transition-colors hover:bg-[var(--glass-surface-hover)]"
                style={{
                  color: dueDate ? 'var(--text-primary)' : 'var(--text-muted)',
                  backgroundColor:
                    openMenu === 'date' ? 'var(--glass-surface-hover)' : 'transparent',
                }}
              >
                <Calendar className="h-3.5 w-3.5 shrink-0 opacity-80" />
                <span>{dueDate ? formatShortDate(dueDate, todayIso) : 'Date'}</span>
              </button>

              {/* Priority Trigger */}
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'priority' ? 'none' : 'priority')}
                aria-label={`Priority: ${PRIORITY_META[priority].label}`}
                aria-expanded={openMenu === 'priority'}
                className="flex h-9 min-w-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-[var(--glass-surface-hover)]"
                style={{
                  color: priority === 'none' ? 'var(--text-muted)' : priorityColor,
                  backgroundColor:
                    openMenu === 'priority' ? 'var(--glass-surface-hover)' : 'transparent',
                }}
              >
                {priority === 'none' ? (
                  <Flag className="h-3.5 w-3.5 shrink-0 opacity-70" />
                ) : (
                  <>
                    <PixelPriorityMark priority={priority} color={priorityColor} />
                    <span className="hidden sm:inline">{PRIORITY_META[priority].short}</span>
                  </>
                )}
              </button>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              aria-label="Add task"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 active:scale-95"
              style={{
                backgroundColor:
                  theme === 'dark' ? 'var(--accent-pistachio)' : 'var(--accent-cherry)',
                color:
                  theme === 'dark' ? 'var(--accent-pistachio-ink)' : 'var(--accent-cherry-ink)',
              }}
            >
              <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="px-3 pb-1 pt-1.5 text-xs font-medium"
            style={{ color: 'var(--text-primary)' }}
          >
            {error}
          </p>
        )}
      </form>

      {/* Contextual Floating Popovers */}
      <AnimatePresence>
        {openMenu === 'category' && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong absolute right-0 top-[calc(100%+8px)] w-64 rounded-xl p-1.5"
          >
            <button
              type="button"
              onClick={() => {
                setCategoryId(null);
                setOpenMenu('none');
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-surface-hover)]"
              style={{
                color: categoryId === null ? 'var(--text-primary)' : 'var(--text-secondary)',
                backgroundColor:
                  categoryId === null ? 'var(--chrome-soft)' : 'transparent',
              }}
            >
              <span className="flex items-center gap-2">
                <Folder className="h-3.5 w-3.5 opacity-80" />
                Today (no category)
              </span>
            </button>
            <div className="my-1 h-px bg-[var(--border-hairline)]" />
            <div className="max-h-56 overflow-y-auto">
              {flatCategories.length === 0 ? (
                <p className="px-2.5 py-2 text-xs text-[var(--text-muted)]">No categories yet</p>
              ) : (
                flatCategories.map((opt) => {
                  const accent = ACCENT_MAP[opt.accent];
                  const active = categoryId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCategoryId(opt.id);
                        setOpenMenu('none');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg py-2 pr-2.5 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-surface-hover)]"
                      style={{
                        paddingLeft: `${10 + opt.depth * 14}px`,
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
                })
              )}
            </div>
          </motion.div>
        )}

        {openMenu === 'date' && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="glass-popover absolute right-0 top-[calc(100%+8px)] rounded-2xl"
          >
            <ModernCalendar
              selectedDate={dueDate}
              todayIso={todayIso}
              theme={theme}
              taskCountsByDate={taskCountsByDate}
              allowClear
              onSelect={(iso) => {
                setDueDate(iso);
                setOpenMenu('none');
              }}
            />
          </motion.div>
        )}

        {openMenu === 'priority' && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="glass-panel-strong absolute right-0 top-[calc(100%+8px)] w-44 rounded-xl p-1.5"
          >
            {PRIORITY_ORDER.map((level) => {
              const meta = PRIORITY_META[level];
              const col = theme === 'dark' ? meta.colorDark : meta.colorLight;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => {
                    setPriority(level);
                    setOpenMenu('none');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-surface-hover)]"
                  style={{
                    color: priority === level ? 'var(--text-primary)' : 'var(--text-secondary)',
                    backgroundColor:
                      priority === level ? 'var(--chrome-soft)' : 'transparent',
                  }}
                >
                  <PixelPriorityMark priority={level} color={col} />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
