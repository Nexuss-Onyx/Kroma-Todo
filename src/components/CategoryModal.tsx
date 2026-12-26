import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { Category, CategoryAccentId, CategoryIconId, ThemeMode } from '../types';
import { ACCENT_LIST, CATEGORY_ICONS } from '../constants/themeMeta';
import { flattenCategoryTree, getDescendantIds } from '../utils/workspaceLogic';
import { PixelCategoryIcon } from './PixelArt';

interface CategoryModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialParentId: string | null;
  editingCategory: Category | null;
  categories: Category[];
  theme: ThemeMode;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    parentId: string | null;
    accent: CategoryAccentId;
    icon: CategoryIconId;
  }) => void;
}

export function CategoryModal({
  open,
  mode,
  initialParentId,
  editingCategory,
  categories,
  theme,
  onClose,
  onSubmit,
}: CategoryModalProps) {
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState<string | null>(initialParentId);
  const [accent, setAccent] = useState<CategoryAccentId>('pistachio');
  const [icon, setIcon] = useState<CategoryIconId>('cube');
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (mode === 'edit' && editingCategory) {
      setName(editingCategory.name);
      setParentId(editingCategory.parentId);
      setAccent(editingCategory.accent);
      setIcon(editingCategory.icon);
    } else {
      setName('');
      setParentId(initialParentId);
      setAccent(ACCENT_LIST[categories.length % ACCENT_LIST.length].id);
      setIcon(CATEGORY_ICONS[categories.length % CATEGORY_ICONS.length].id);
    }
    const timer = setTimeout(() => nameRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open, mode, editingCategory, initialParentId, categories.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const forbiddenParents = (() => {
    if (mode !== 'edit' || !editingCategory) return new Set<string>();
    const set = getDescendantIds(categories, editingCategory.id);
    set.add(editingCategory.id);
    return set;
  })();

  const parentOptions = flattenCategoryTree(categories).filter(
    (opt) => !forbiddenParents.has(opt.id)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give this category a name');
      nameRef.current?.focus();
      return;
    }
    onSubmit({ name: trimmed, parentId, accent, icon });
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel-strong w-full max-w-md rounded-2xl p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="category-modal-title"
                className="font-display text-lg font-semibold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {mode === 'edit' ? 'Edit category' : initialParentId ? 'New subcategory' : 'New category'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="category-name-input"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Name
                </label>
                <input
                  id="category-name-input"
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Design System"
                  className="glass-inset w-full rounded-xl px-3 py-2.5 text-sm font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                {error && (
                  <p
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {error}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="category-parent-select"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Inside
                </label>
                <select
                  id="category-parent-select"
                  value={parentId ?? ''}
                  onChange={(e) => setParentId(e.target.value || null)}
                  className="glass-inset w-full rounded-xl px-3 py-2.5 text-sm font-medium focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <option value="">Top level</option>
                  {parentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {'\u00A0'.repeat(opt.depth * 3)}
                      {opt.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Icon
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  {CATEGORY_ICONS.map((item) => {
                    const selected = icon === item.id;
                    const activeAccent = ACCENT_LIST.find((a) => a.id === accent) ?? ACCENT_LIST[0];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Icon ${item.label}`}
                        aria-pressed={selected}
                        onClick={() => setIcon(item.id)}
                        className="flex h-10 items-center justify-center rounded-xl border transition-all active:scale-95"
                        style={{
                          borderColor: selected ? 'var(--border-strong)' : 'var(--border-hairline)',
                          backgroundColor: selected
                            ? theme === 'dark'
                              ? activeAccent.softBgDark
                              : activeAccent.softBgLight
                            : 'transparent',
                          color: selected
                            ? theme === 'dark'
                              ? activeAccent.darkText
                              : activeAccent.lightText
                            : 'var(--text-muted)',
                        }}
                      >
                        <PixelCategoryIcon icon={item.id} className="h-4 w-4" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Tint
                </span>
                <div className="flex items-center gap-2">
                  {ACCENT_LIST.map((sw) => {
                    const selected = accent === sw.id;
                    return (
                      <button
                        key={sw.id}
                        type="button"
                        aria-label={`Tint ${sw.label}`}
                        aria-pressed={selected}
                        onClick={() => setAccent(sw.id)}
                        className={`h-8 w-8 rounded-full border-2 transition-transform active:scale-90 ${
                          selected ? 'scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor: sw.swatch,
                          borderColor: selected
                            ? theme === 'dark'
                              ? '#f0eee4'
                              : '#171a21'
                            : 'transparent',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl px-4 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 rounded-xl px-5 text-sm font-semibold transition-transform active:scale-95"
                  style={{
                    backgroundColor:
                      theme === 'dark' ? 'var(--accent-pistachio)' : 'var(--accent-cherry)',
                    color:
                      theme === 'dark'
                        ? 'var(--accent-pistachio-ink)'
                        : 'var(--accent-cherry-ink)',
                  }}
                >
                  {mode === 'edit' ? 'Save' : 'Create'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
