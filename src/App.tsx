import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  Flame,
  FolderKanban,
  FolderPlus,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type {
  Category,
  CategoryAccentId,
  CategoryIconId,
  DragPayload,
  DropPosition,
  FilterMode,
  Priority,
  Todo,
  UndoEntry,
  WorkspaceState,
} from './types';
import { createSeedWorkspace } from './data/seed';
import {
  createId,
  deleteCategoryRecursive,
  getCategoryAncestorIds,
  getChildCategories,
  getDashboardDayTodos,
  getFocusedTodosSorted,
  getRecursiveTodoCounts,
  getTodayIso,
  matchesFilter,
  moveCategory,
  moveTodo,
  shouldShowCategoryInFilter,
  sortTodosForDisplay,
} from './utils/workspaceLogic';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import {
  KromaEmblem,
  PixelEmptyStateArt,
  PixelThemeGlyph,
} from './components/PixelArt';
import { QuickComposer } from './components/QuickComposer';
import { TodoRow } from './components/TodoRow';
import { CategoryNode } from './components/CategoryNode';
import { CategoryModal } from './components/CategoryModal';
import { TopBarDateStrip } from './components/TopBarDateStrip';
import { BottomNavDock } from './components/BottomNavDock';
import { PortalPopover } from './components/PortalPopover';
import { HomeDashboard } from './components/HomeDashboard';
import { ContextActionModal, type ContextModalTarget } from './components/ContextActionModal';
import { CloudSyncIndicator } from './components/CloudSyncIndicator';
import {
  type CloudSyncStatus,
  SYNC_CLIENT_ID,
  fetchCloudWorkspace,
  getStoredPendingSync,
  getStoredRevision,
  getSyncApiBase,
  isValidWorkspaceState,
  normalizeWorkspaceState,
  pushCloudWorkspace,
  setStoredPendingSync,
  setStoredRevision,
} from './utils/cloudSync';

const STORAGE_KEY = 'kroma.workspace.v1';

function loadInitialState(): WorkspaceState {
  if (typeof window === 'undefined') return createSeedWorkspace();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedWorkspace();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.todos)) {
      return createSeedWorkspace();
    }
    return {
      categories: parsed.categories,
      todos: parsed.todos,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      showCompleted: typeof parsed.showCompleted === 'boolean' ? parsed.showCompleted : true,
      todayCollapsed: typeof parsed.todayCollapsed === 'boolean' ? parsed.todayCollapsed : true,
    };
  } catch {
    return createSeedWorkspace();
  }
}

export default function App() {
  const [state, setState] = useState<WorkspaceState>(loadInitialState);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [dragPayload, setDragPayload] = useState<DragPayload | null>(null);
  const [todayDropActive, setTodayDropActive] = useState(false);
  const [rootPromoteActive, setRootPromoteActive] = useState(false);
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const closeMoreMenu = useCallback(() => setMoreMenuOpen(false), []);

  const [contextTarget, setContextTarget] = useState<ContextModalTarget | null>(null);
  const [dateFlight, setDateFlight] = useState<{
    id: number;
    label: string;
    fromX: number;
    fromY: number;
    fromW: number;
    fromH: number;
    toX: number;
    toY: number;
  } | null>(null);
  const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    parentId: string | null;
    editing: Category | null;
  }>({
    open: false,
    mode: 'create',
    parentId: null,
    editing: null,
  });

  const todayIso = getTodayIso();
  const [selectedDate, setSelectedDate] = useState<string | null>(todayIso);
  const [stripCenterIso, setStripCenterIso] = useState<string>(todayIso);
  const [pinnedCategoryIds, setPinnedCategoryIds] = useState<Set<string>>(() => new Set());

  const isDatedView = filter === 'scheduled';
  const isProjectsView = filter === 'projects';
  const isFocusView = filter === 'high';
  const activeDateIso = selectedDate ?? todayIso;

  // Sync Tailwind .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  const apiBase = useMemo(() => getSyncApiBase(), []);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'waiting'
  );
  const skipNextSyncRef = useRef(false);
  const syncPendingRef = useRef<boolean>(getStoredPendingSync());
  const syncRevisionRef = useRef<number>(getStoredRevision());
  const hasHydratedOnceRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const queuedFollowupRef = useRef(false);
  const syncDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const applyRemoteState = useCallback((remoteState: WorkspaceState, revision: number) => {
    syncRevisionRef.current = revision;
    setStoredRevision(revision);
    syncPendingRef.current = false;
    setStoredPendingSync(false);
    skipNextSyncRef.current = true;
    setState(remoteState);
  }, []);

  const syncWithCloud = useCallback(
    async (options?: { showSpinnerWhenClean?: boolean }) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      if (syncInFlightRef.current) {
        queuedFollowupRef.current = true;
        return;
      }

      syncInFlightRef.current = true;
      const pushingLocal = syncPendingRef.current;
      if (pushingLocal || options?.showSpinnerWhenClean) {
        setSyncStatus('queued');
      }

      try {
        if (syncPendingRef.current) {
          const snapshot = stateRef.current;
          const res = await pushCloudWorkspace(apiBase, snapshot);
          if (stateRef.current === snapshot) {
            syncPendingRef.current = false;
            setStoredPendingSync(false);
          } else {
            queuedFollowupRef.current = true;
          }
          if (res.revision > syncRevisionRef.current) {
            syncRevisionRef.current = res.revision;
            setStoredRevision(res.revision);
          }
          hasHydratedOnceRef.current = true;
          setSyncStatus('synced');
        } else {
          const remote = await fetchCloudWorkspace(apiBase);
          if (!remote) {
            setSyncStatus(
              typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'waiting'
            );
            return;
          }
          if (remote.state) {
            if (!hasHydratedOnceRef.current || remote.revision > syncRevisionRef.current) {
              applyRemoteState(remote.state, remote.revision);
            } else if (remote.revision === syncRevisionRef.current) {
              setStoredRevision(remote.revision);
            }
            hasHydratedOnceRef.current = true;
            setSyncStatus('synced');
          } else {
            const pushed = await pushCloudWorkspace(apiBase, stateRef.current);
            syncRevisionRef.current = pushed.revision;
            setStoredRevision(pushed.revision);
            hasHydratedOnceRef.current = true;
            setSyncStatus('synced');
          }
        }
      } catch {
        setSyncStatus(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'waiting'
        );
      } finally {
        syncInFlightRef.current = false;
        if (queuedFollowupRef.current && (typeof navigator === 'undefined' || navigator.onLine)) {
          queuedFollowupRef.current = false;
          void syncWithCloud();
        }
      }
    },
    [apiBase, applyRemoteState]
  );

  // Initial local-first cloud reconciliation + online/offline & foreground focus sync
  useEffect(() => {
    void syncWithCloud({ showSpinnerWhenClean: true });

    const onOnline = () => {
      void syncWithCloud({ showSpinnerWhenClean: true });
    };
    const onOffline = () => {
      setSyncStatus('offline');
    };
    const onForeground = () => {
      if (document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      void syncWithCloud();
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('focus', onForeground);
    document.addEventListener('visibilitychange', onForeground);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('focus', onForeground);
      document.removeEventListener('visibilitychange', onForeground);
    };
  }, [syncWithCloud]);

  // Real-time cross-device SSE listener
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      source?.close();
      source = new EventSource(`${apiBase}/api/workspace/events`);

      source.addEventListener('workspace', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as {
            state?: Partial<WorkspaceState> | null;
            revision?: number;
            clientId?: string | null;
          };
          if (!payload || !payload.state || !isValidWorkspaceState(payload.state)) return;
          if (payload.clientId === SYNC_CLIENT_ID) return;
          const rev =
            typeof payload.revision === 'number' && Number.isFinite(payload.revision)
              ? payload.revision
              : 0;
          if (rev <= syncRevisionRef.current && hasHydratedOnceRef.current) return;
          if (syncPendingRef.current || syncInFlightRef.current) return;
          hasHydratedOnceRef.current = true;
          applyRemoteState(normalizeWorkspaceState(payload.state), rev);
          setSyncStatus('synced');
        } catch {
          // Ignore malformed SSE payload
        }
      });

      source.onerror = () => {
        source?.close();
        source = null;
        if (!disposed && (typeof navigator === 'undefined' || navigator.onLine)) {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connect, 4500);
        }
      };
    };

    connect();
    const onOnline = () => connect();
    window.addEventListener('online', onOnline);

    return () => {
      disposed = true;
      window.removeEventListener('online', onOnline);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [apiBase, applyRemoteState]);

  // Persist locally immediately (offline-first) and queue debounced cloud batch
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    syncPendingRef.current = true;
    setStoredPendingSync(true);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('queued');
    if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
    syncDebounceRef.current = setTimeout(() => {
      void syncWithCloud();
    }, 260);

    return () => {
      if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
    };
  }, [state, syncWithCloud]);

  const handleRetrySync = useCallback(() => {
    if (syncDebounceRef.current) {
      clearTimeout(syncDebounceRef.current);
      syncDebounceRef.current = null;
    }
    void syncWithCloud({ showSpinnerWhenClean: true });
  }, [syncWithCloud]);

  // Focus search when opened
  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  // Close top bar more menu if switching to Date view
  useEffect(() => {
    if (isDatedView) setMoreMenuOpen(false);
  }, [isDatedView]);

  // Keyboard shortcut: "/" opens search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (e.key === '/' && !inInput) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pushUndo = (label: string, categories: Category[], todos: Todo[]) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoEntry({ label, categories, todos });
    undoTimerRef.current = setTimeout(() => setUndoEntry(null), 6000);
  };

  const handleUndo = () => {
    if (!undoEntry) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setState((prev) => ({
      ...prev,
      categories: undoEntry.categories,
      todos: undoEntry.todos,
    }));
    setUndoEntry(null);
  };

  const counts = useMemo(
    () => getRecursiveTodoCounts(state.categories, state.todos),
    [state.categories, state.todos]
  );

  const taskCountsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const todo of state.todos) {
      if (!todo.completed && todo.dueDate) {
        map.set(todo.dueDate, (map.get(todo.dueDate) ?? 0) + 1);
      }
    }
    return map;
  }, [state.todos]);

  const isHomeDashboard = filter === 'all';

  const anySectionExpanded = useMemo(
    () =>
      isHomeDashboard || isProjectsView
        ? state.categories.some((c) => !c.collapsed)
        : !state.todayCollapsed || state.categories.some((c) => !c.collapsed),
    [isHomeDashboard, isProjectsView, state.todayCollapsed, state.categories]
  );

  const handleToggleAllSections = () => {
    const nextCollapsed = anySectionExpanded;
    setState((prev) => ({
      ...prev,
      todayCollapsed: isHomeDashboard || isProjectsView ? prev.todayCollapsed : nextCollapsed,
      categories: prev.categories.map((c) => ({ ...c, collapsed: nextCollapsed })),
    }));
  };

  const handleSelectNavTab = (tab: 'scheduled' | 'all' | 'projects' | 'high') => {
    setFilter(tab);
    if (tab === 'all' || tab === 'projects') {
      setPinnedCategoryIds(new Set());
    }
    if (tab === 'scheduled' && !selectedDate) {
      setSelectedDate(todayIso);
      setStripCenterIso(todayIso);
    }
  };

  const handleJumpToDatedFromCard = useCallback(
    (iso: string, originRect: DOMRect | null, label: string) => {
      if (originRect && headerRef.current) {
        const hdr = headerRef.current.getBoundingClientRect();
        // Target center of the 13-day rail inside top bar (left area before cal/+ controls)
        const targetX = hdr.left + Math.max(40, (hdr.width - 84) / 2);
        const targetY = hdr.top + hdr.height / 2;
        if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
        setDateFlight({
          id: Date.now(),
          label,
          fromX: originRect.left + originRect.width / 2,
          fromY: originRect.top + 18,
          fromW: Math.min(originRect.width, 220),
          fromH: 40,
          toX: targetX,
          toY: targetY,
        });
        flightTimerRef.current = setTimeout(() => setDateFlight(null), 500);
      }
      // Auto-expand categories containing tasks on that target date so jumping in reveals them immediately
      setState((prev) => {
        const matchingCategoryIds = prev.todos
          .filter((t) => t.dueDate === iso && t.categoryId)
          .map((t) => t.categoryId as string);
        if (matchingCategoryIds.length === 0) return prev;
        const toExpand = new Set<string>();
        for (const catId of matchingCategoryIds) {
          toExpand.add(catId);
          for (const anc of getCategoryAncestorIds(prev.categories, catId)) {
            toExpand.add(anc);
          }
        }
        return {
          ...prev,
          todayCollapsed: false,
          categories: prev.categories.map((c) =>
            toExpand.has(c.id) ? { ...c, collapsed: false } : c
          ),
        };
      });
      setSelectedDate(iso);
      setStripCenterIso(iso);
      setFilter('scheduled');
    },
    []
  );

  const uncategorizedTodos = useMemo(
    () =>
      sortTodosForDisplay(
        state.todos
          .filter((t) => t.categoryId === null)
          .filter((t) =>
            matchesFilter(
              t,
              filter,
              searchQuery,
              state.showCompleted,
              todayIso,
              'Today',
              isDatedView ? activeDateIso : null
            )
          )
      ),
    [state.todos, filter, searchQuery, state.showCompleted, todayIso, isDatedView, activeDateIso]
  );

  const dashboardPastTodos = useMemo(
    () =>
      getDashboardDayTodos(
        state.todos,
        state.categories,
        'past',
        todayIso,
        searchQuery,
        state.showCompleted
      ),
    [state.todos, state.categories, todayIso, searchQuery, state.showCompleted]
  );

  const dashboardTodayTodos = useMemo(
    () =>
      getDashboardDayTodos(
        state.todos,
        state.categories,
        'today',
        todayIso,
        searchQuery,
        state.showCompleted
      ),
    [state.todos, state.categories, todayIso, searchQuery, state.showCompleted]
  );

  const dashboardYesterdayTodos = useMemo(
    () =>
      getDashboardDayTodos(
        state.todos,
        state.categories,
        'yesterday',
        todayIso,
        searchQuery,
        state.showCompleted
      ),
    [state.todos, state.categories, todayIso, searchQuery, state.showCompleted]
  );

  const dashboardTomorrowTodos = useMemo(
    () =>
      getDashboardDayTodos(
        state.todos,
        state.categories,
        'tomorrow',
        todayIso,
        searchQuery,
        state.showCompleted
      ),
    [state.todos, state.categories, todayIso, searchQuery, state.showCompleted]
  );

  const visibleRootCategories = useMemo(
    () =>
      getChildCategories(state.categories, null).filter((cat) =>
        shouldShowCategoryInFilter(
          cat.id,
          state.categories,
          state.todos,
          filter,
          searchQuery,
          state.showCompleted,
          todayIso,
          isDatedView ? activeDateIso : null,
          pinnedCategoryIds
        )
      ),
    [
      state.categories,
      state.todos,
      filter,
      searchQuery,
      state.showCompleted,
      todayIso,
      isDatedView,
      activeDateIso,
      pinnedCategoryIds,
    ]
  );

  const focusedTodos = useMemo(
    () =>
      getFocusedTodosSorted(
        state.todos,
        state.categories,
        searchQuery,
        state.showCompleted,
        todayIso
      ),
    [state.todos, state.categories, searchQuery, state.showCompleted, todayIso]
  );

  const draggedCategoryObj =
    dragPayload?.type === 'category'
      ? state.categories.find((c) => c.id === dragPayload.id) ?? null
      : null;

  const isFilteredEmpty = isFocusView
    ? focusedTodos.length === 0
    : isHomeDashboard
    ? searchQuery.trim().length > 0 &&
      dashboardPastTodos.length === 0 &&
      dashboardTodayTodos.length === 0 &&
      dashboardYesterdayTodos.length === 0 &&
      dashboardTomorrowTodos.length === 0 &&
      visibleRootCategories.length === 0
    : isProjectsView
    ? searchQuery.trim().length > 0 && visibleRootCategories.length === 0
    : uncategorizedTodos.length === 0 && visibleRootCategories.length === 0;

  // CRUD Handlers
  const addTodo = (payload: {
    title: string;
    categoryId: string | null;
    priority: Priority;
    dueDate: string | null;
  }) => {
    setState((prev) => {
      const siblingCount = prev.todos.filter((t) => t.categoryId === payload.categoryId).length;
      const nextTodo: Todo = {
        id: createId('todo'),
        title: payload.title,
        completed: false,
        categoryId: payload.categoryId,
        order: siblingCount,
        priority: payload.priority,
        dueDate: payload.dueDate,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      return {
        ...prev,
        todos: [
          nextTodo,
          ...prev.todos.map((t) =>
            t.categoryId === payload.categoryId ? { ...t, order: t.order + 1 } : t
          ),
        ],
        todayCollapsed: payload.categoryId === null ? false : prev.todayCollapsed,
        categories: payload.categoryId
          ? prev.categories.map((c) =>
              c.id === payload.categoryId ? { ...c, collapsed: false } : c
            )
          : prev.categories,
      };
    });
  };

  const toggleTodo = (id: string) => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? new Date().toISOString() : null,
            }
          : t
      ),
    }));
  };

  const updateTodo = (
    id: string,
    patch: Partial<Pick<Todo, 'title' | 'priority' | 'dueDate' | 'categoryId'>>
  ) => {
    setState((prev) => {
      if (patch.categoryId !== undefined) {
        const current = prev.todos.find((t) => t.id === id);
        if (current && current.categoryId !== patch.categoryId) {
          const moved = moveTodo(prev.todos, id, patch.categoryId);
          return {
            ...prev,
            todos: moved.map((t) => (t.id === id ? { ...t, ...patch } : t)),
          };
        }
      }
      return {
        ...prev,
        todos: prev.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      };
    });
  };

  const deleteTodo = (id: string) => {
    const target = state.todos.find((t) => t.id === id);
    if (!target) return;
    pushUndo(`Deleted "${target.title}"`, state.categories, state.todos);
    setState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => t.id !== id),
    }));
  };

  const toggleCategoryCollapse = (categoryId: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId ? { ...c, collapsed: !c.collapsed } : c
      ),
    }));
  };

  const handleCategorySubmit = (payload: {
    name: string;
    parentId: string | null;
    accent: CategoryAccentId;
    icon: CategoryIconId;
  }) => {
    if (modalState.mode === 'edit' && modalState.editing) {
      const editId = modalState.editing.id;
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === editId
            ? {
                ...c,
                name: payload.name,
                parentId: payload.parentId,
                accent: payload.accent,
                icon: payload.icon,
              }
            : c
        ),
      }));
      return;
    }

    const newCatId = createId('cat');
    const ancestorIds = getCategoryAncestorIds(state.categories, payload.parentId);
    const ancestorSet = new Set(ancestorIds);
    setPinnedCategoryIds((prev) => {
      const next = new Set(prev);
      next.add(newCatId);
      for (const ancId of ancestorIds) next.add(ancId);
      return next;
    });

    setState((prev) => {
      const siblingCount = prev.categories.filter((c) => c.parentId === payload.parentId).length;
      const nextCat: Category = {
        id: newCatId,
        name: payload.name,
        parentId: payload.parentId,
        order: siblingCount,
        accent: payload.accent,
        icon: payload.icon,
        collapsed: false,
        createdAt: new Date().toISOString(),
      };
      return {
        ...prev,
        categories: [
          ...prev.categories.map((c) =>
            ancestorSet.has(c.id) ? { ...c, collapsed: false } : c
          ),
          nextCat,
        ],
      };
    });
  };

  const deleteCategory = (categoryId: string) => {
    const target = state.categories.find((c) => c.id === categoryId);
    if (!target) return;
    pushUndo(`Deleted "${target.name}"`, state.categories, state.todos);
    setState((prev) => {
      const result = deleteCategoryRecursive(prev.categories, prev.todos, categoryId);
      return {
        ...prev,
        categories: result.categories,
        todos: result.todos,
      };
    });
  };

  // Drag-and-drop handlers
  const handleDropTodoOnRow = (
    targetTodoId: string,
    targetCategoryId: string | null,
    position: 'before' | 'after'
  ) => {
    if (dragPayload?.type !== 'todo') return;
    setState((prev) => ({
      ...prev,
      todos: moveTodo(prev.todos, dragPayload.id, targetCategoryId, targetTodoId, position),
    }));
    setDragPayload(null);
  };

  const handleDropTodoOnCategory = (targetCategoryId: string | null) => {
    if (dragPayload?.type !== 'todo') return;
    setState((prev) => ({
      ...prev,
      todos: moveTodo(prev.todos, dragPayload.id, targetCategoryId),
      todayCollapsed: targetCategoryId === null ? false : prev.todayCollapsed,
      categories: targetCategoryId
        ? prev.categories.map((c) =>
            c.id === targetCategoryId ? { ...c, collapsed: false } : c
          )
        : prev.categories,
    }));
    setDragPayload(null);
    setTodayDropActive(false);
  };

  const handleDropCategoryOnCategory = (targetCategoryId: string | null, position: DropPosition) => {
    if (dragPayload?.type !== 'category') return;
    setState((prev) => ({
      ...prev,
      categories: moveCategory(prev.categories, dragPayload.id, targetCategoryId, position),
    }));
    setDragPayload(null);
    setRootPromoteActive(false);
  };

  const hasTodaySection =
    !isFocusView && (filter === 'all' || uncategorizedTodos.length > 0);
  const accentColor =
    state.theme === 'dark' ? 'var(--accent-pistachio)' : 'var(--accent-cherry)';

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative isolate min-h-screen w-full"
        style={{
          paddingTop: 'var(--kroma-safe-top)',
          paddingLeft: 'var(--kroma-safe-left)',
          paddingRight: 'var(--kroma-safe-right)',
          paddingBottom: 'calc(6rem + var(--kroma-safe-bottom))',
        }}
      >
        <AmbientBackdrop theme={state.theme} />

        {/* Single-Page Centered Focus Shell — Zero Sidebar */}
        <div className="relative z-10 mx-auto w-full max-w-3xl px-3 pt-4 sm:px-6 sm:pt-7">
          {/* Fixed-Height Minimal Glass Top Bar with Smooth Sliding Date Strip */}
          <header
            ref={headerRef}
            className="glass-panel specular-rim sticky z-30 h-[52px] overflow-hidden rounded-2xl px-2.5 sm:px-3.5"
            style={{ top: 'calc(0.75rem + var(--kroma-safe-top))' }}
          >
            <div className="relative h-full w-full">
              {/* Normal Header Content: Kroma | [Theme] [Category] [+] [⋯] */}
              <motion.div
                initial={false}
                animate={{
                  x: isDatedView ? '-100%' : '0%',
                  opacity: isDatedView ? 0 : 1,
                }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                style={{ pointerEvents: isDatedView ? 'none' : 'auto' }}
                aria-hidden={isDatedView}
                className="absolute inset-0 flex items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <KromaEmblem className="h-6.5 w-6.5 shrink-0" />
                  <h1
                    className="font-display pl-0.5 text-[17px] font-bold tracking-tight whitespace-nowrap"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Kroma
                  </h1>
                  <CloudSyncIndicator
                    status={syncStatus}
                    onRetry={handleRetrySync}
                    tabIndex={isDatedView ? -1 : 0}
                  />
                </div>

                {/* Exact Requested Order: Light/Dark · Category · Plus · Three Dots */}
                <div className="flex shrink-0 items-center gap-1">
                  {/* 1. Theme Toggle */}
                  <button
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        theme: prev.theme === 'dark' ? 'light' : 'dark',
                      }))
                    }
                    aria-label={
                      state.theme === 'dark'
                        ? 'Switch to soft light mode'
                        : 'Switch to charcoal dark mode'
                    }
                    title={
                      state.theme === 'dark'
                        ? 'Soft mist light mode'
                        : 'Chromium charcoal dark mode'
                    }
                    tabIndex={isDatedView ? -1 : 0}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95"
                  >
                    <PixelThemeGlyph theme={state.theme} className="h-4 w-4" />
                  </button>

                  {/* 2. New Category */}
                  <button
                    type="button"
                    onClick={() =>
                      setModalState({
                        open: true,
                        mode: 'create',
                        parentId: null,
                        editing: null,
                      })
                    }
                    aria-label="New category"
                    title="New category"
                    tabIndex={isDatedView ? -1 : 0}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95"
                  >
                    <FolderPlus className="h-4 w-4" />
                  </button>

                  {/* 3. Plus (Toggle Composer) */}
                  <button
                    type="button"
                    onClick={() => setComposerOpen((v) => !v)}
                    aria-label={composerOpen ? 'Close task composer' : 'Add task'}
                    aria-expanded={composerOpen}
                    title={composerOpen ? 'Close composer' : 'Add task'}
                    data-testid="topbar-add-btn"
                    tabIndex={isDatedView ? -1 : 0}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95"
                    style={{
                      color: composerOpen ? 'var(--chrome-ink)' : 'var(--text-primary)',
                      backgroundColor: composerOpen ? 'var(--chrome-solid)' : 'transparent',
                    }}
                  >
                    <Plus
                      className={`h-4 w-4 stroke-[2.25] transition-transform duration-200 ${
                        composerOpen ? 'rotate-45' : ''
                      }`}
                    />
                  </button>

                  {/* 4. Three Dots Overflow (Expand/Collapse, Search, Show/Hide Completed) */}
                  <button
                    ref={moreBtnRef}
                    type="button"
                    onClick={() => setMoreMenuOpen((v) => !v)}
                    aria-label="More workspace options"
                    aria-expanded={moreMenuOpen}
                    aria-haspopup="menu"
                    data-testid="topbar-more-btn"
                    tabIndex={isDatedView ? -1 : 0}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95 ${
                      moreMenuOpen
                        ? 'bg-[var(--glass-surface-hover)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>

              {/* Minimal Sliding Date Strip Content (slides right→left on open, left→right on exit) */}
              <motion.div
                initial={false}
                animate={{
                  x: isDatedView ? '0%' : '100%',
                  opacity: isDatedView ? 1 : 0,
                }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                style={{ pointerEvents: isDatedView ? 'auto' : 'none' }}
                aria-hidden={!isDatedView}
                className="absolute inset-0 flex items-center"
              >
                <TopBarDateStrip
                  todayIso={todayIso}
                  selectedDate={activeDateIso}
                  stripCenterIso={stripCenterIso}
                  theme={state.theme}
                  taskCountsByDate={taskCountsByDate}
                  composerOpen={composerOpen}
                  onSelectDate={(iso) => setSelectedDate(iso)}
                  onJumpToDate={(iso) => {
                    setSelectedDate(iso);
                    setStripCenterIso(iso);
                  }}
                  onToggleComposer={() => setComposerOpen((v) => !v)}
                />
              </motion.div>
            </div>
          </header>

          {/* Portaled Top Bar Three-Dots Menu */}
          <PortalPopover
            open={moreMenuOpen}
            anchorRef={moreBtnRef}
            onClose={closeMoreMenu}
            align="right"
            className="w-48 p-1.5"
          >
            <div role="menu" aria-label="Workspace actions" className="space-y-0.5">
              {!isFocusView && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    handleToggleAllSections();
                    closeMoreMenu();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
                >
                  {anySectionExpanded ? (
                    <ChevronsDownUp className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  ) : (
                    <ChevronsUpDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  )}
                  <span>{anySectionExpanded ? 'Collapse all' : 'Expand all'}</span>
                </button>
              )}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSearchOpen(true);
                  closeMoreMenu();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
              >
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Search</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setState((prev) => ({ ...prev, showCompleted: !prev.showCompleted }));
                  closeMoreMenu();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--glass-surface-hover)]"
              >
                {state.showCompleted ? (
                  <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <Eye className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                )}
                <span>{state.showCompleted ? 'Hide completed' : 'Show completed'}</span>
              </button>
            </div>
          </PortalPopover>

          <main className="mt-3.5 space-y-3 sm:mt-4">
            {/* Toggleable Inline Quick Capture Composer — Hidden by Default */}
            <AnimatePresence initial={false}>
              {composerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.99 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  <QuickComposer
                    categories={state.categories}
                    theme={state.theme}
                    defaultDueDate={isDatedView ? activeDateIso : todayIso}
                    defaultPriority={isFocusView ? 'high' : 'none'}
                    autoFocus
                    onClose={() => setComposerOpen(false)}
                    taskCountsByDate={taskCountsByDate}
                    onAddTodo={(payload) => {
                      addTodo(payload);
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Expandable Search Input Row */}
            <AnimatePresence initial={false}>
              {searchOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div className="glass-inset flex h-9 items-center gap-2 rounded-xl px-3">
                    <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <label htmlFor="workspace-search" className="sr-only">
                      Search tasks and categories
                    </label>
                    <input
                      id="workspace-search"
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setSearchQuery('');
                          setSearchOpen(false);
                        }
                      }}
                      placeholder="Search tasks or categories…"
                      className="min-w-0 flex-1 bg-transparent text-xs font-medium placeholder:text-[var(--text-muted)] focus:outline-none sm:text-sm"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchOpen(false);
                      }}
                      aria-label="Close search"
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Promote-to-root drop rail while dragging a nested category */}
            <AnimatePresence>
              {!isFocusView && draggedCategoryObj && draggedCategoryObj.parentId !== null && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setRootPromoteActive(true);
                  }}
                  onDragLeave={() => setRootPromoteActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropCategoryOnCategory(null, 'after');
                  }}
                  className="flex h-10 items-center justify-center rounded-xl border border-dashed text-xs font-medium transition-colors"
                  style={{
                    borderColor: rootPromoteActive ? 'var(--chrome-solid)' : 'var(--border-strong)',
                    backgroundColor: rootPromoteActive
                      ? 'var(--chrome-soft)'
                      : 'var(--glass-inset)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Move “{draggedCategoryObj.name}” to top level
                </motion.div>
              )}
            </AnimatePresence>

            {/* Filtered Empty State */}
            {isFilteredEmpty ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-panel flex flex-col items-center justify-center gap-3 rounded-2xl px-6 py-12 text-center"
              >
                <PixelEmptyStateArt />
                <div className="space-y-1">
                  <p
                    className="font-display text-sm font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {isFocusView
                      ? 'No focused tasks'
                      : isDatedView
                      ? 'Nothing scheduled'
                      : 'No matches'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {isFocusView
                      ? 'Mark Focus from a task menu.'
                      : 'Tap + to add a task.'}
                  </p>
                </div>
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="mt-1 flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: accentColor,
                      color:
                        state.theme === 'dark'
                          ? 'var(--accent-pistachio-ink)'
                          : 'var(--accent-cherry-ink)',
                    }}
                  >
                    Clear search
                  </button>
                )}
              </motion.div>
            ) : isFocusView ? (
              /* FOCUS VIEW: Flat Single Checklist (No Categories), Priority & Date Ordered */
              <motion.section
                key="focus-flat-list"
                aria-label="Focused tasks"
                data-testid="focus-flat-section"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="glass-panel specular-rim rounded-2xl p-2 sm:p-2.5"
              >
                <div className="mb-1.5 flex items-center gap-2 px-1.5 pt-0.5">
                  <span
                    className="flex h-5.5 w-5.5 items-center justify-center rounded-lg bg-[var(--chrome-soft)] text-[var(--text-primary)]"
                    aria-hidden="true"
                  >
                    <Flame className="h-3.5 w-3.5" />
                  </span>
                  <span
                    className="font-display text-[14.5px] font-semibold tracking-tight"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Focus
                  </span>
                  <span className="ml-auto font-mono text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                    {focusedTodos.filter((t) => !t.completed).length} pending
                  </span>
                </div>

                <div className="space-y-1">
                  <AnimatePresence initial={false}>
                    {focusedTodos.map((todo) => (
                      <TodoRow
                        key={todo.id}
                        todo={todo}
                        categories={state.categories}
                        theme={state.theme}
                        dragPayload={dragPayload}
                        taskCountsByDate={taskCountsByDate}
                        showCategoryHint
                        onToggleComplete={toggleTodo}
                        onUpdateTodo={updateTodo}
                        onDeleteTodo={deleteTodo}
                        onOpenContextModal={(t, anchor) =>
                          setContextTarget({ type: 'todo', todoId: t.id, anchor })
                        }
                        onDragStartTodo={(id) => setDragPayload({ type: 'todo', id })}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setTodayDropActive(false);
                          setRootPromoteActive(false);
                        }}
                        onDropTodoOnRow={handleDropTodoOnRow}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </motion.section>
            ) : isHomeDashboard ? (
              /* HOME BENTO DASHBOARD: Hero Today · Yesterday/Tomorrow 2-Grid · Past Days · Projects One Row */
              <HomeDashboard
                categories={state.categories}
                visibleRootCategories={visibleRootCategories}
                todos={state.todos}
                pastTodos={dashboardPastTodos}
                todayTodos={dashboardTodayTodos}
                yesterdayTodos={dashboardYesterdayTodos}
                tomorrowTodos={dashboardTomorrowTodos}
                counts={counts}
                theme={state.theme}
                todayIso={todayIso}
                searchQuery={searchQuery}
                showCompleted={state.showCompleted}
                pinnedCategoryIds={pinnedCategoryIds}
                taskCountsByDate={taskCountsByDate}
                dragPayload={dragPayload}
                onAddTodo={addTodo}
                onToggleTodo={toggleTodo}
                onUpdateTodo={updateTodo}
                onDeleteTodo={deleteTodo}
                onOpenContextModal={(t, anchor) =>
                  setContextTarget(
                    t.type === 'todo'
                      ? { type: 'todo', todoId: t.todo.id, anchor }
                      : { type: 'category', categoryId: t.category.id, anchor }
                  )
                }
                onJumpToDatedFromCard={handleJumpToDatedFromCard}
                onToggleCategoryCollapse={toggleCategoryCollapse}
                onRequestNewCategory={(parentId) =>
                  setModalState({
                    open: true,
                    mode: 'create',
                    parentId,
                    editing: null,
                  })
                }
                onRequestEditCategory={(category) =>
                  setModalState({
                    open: true,
                    mode: 'edit',
                    parentId: category.parentId,
                    editing: category,
                  })
                }
                onDeleteCategory={deleteCategory}
                onDragStartTodo={(id) => setDragPayload({ type: 'todo', id })}
                onDragStartCategory={(id) => setDragPayload({ type: 'category', id })}
                onDragEnd={() => {
                  setDragPayload(null);
                  setTodayDropActive(false);
                  setRootPromoteActive(false);
                }}
                onDropTodoOnRow={handleDropTodoOnRow}
                onDropTodoOnCategory={handleDropTodoOnCategory}
                onDropCategoryOnCategory={handleDropCategoryOnCategory}
              />
            ) : isProjectsView ? (
              /* DEDICATED PROJECTS VIEW: Focus solely on listing all projects & subcategories */
              <motion.section
                key="projects-list-view"
                aria-label="All projects and categories"
                data-testid="projects-view-section"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--chrome-soft)] text-[var(--text-primary)]"
                      aria-hidden="true"
                    >
                      <FolderKanban className="h-3.5 w-3.5" />
                    </span>
                    <h2
                      className="font-display text-[15px] font-semibold tracking-tight"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Projects
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setModalState({
                        open: true,
                        mode: 'create',
                        parentId: null,
                        editing: null,
                      })
                    }
                    className="flex h-7 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition-transform active:scale-95"
                    style={{
                      backgroundColor: accentColor,
                      color:
                        state.theme === 'dark'
                          ? 'var(--accent-pistachio-ink)'
                          : 'var(--accent-cherry-ink)',
                    }}
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    <span>New project</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {visibleRootCategories.map((cat) => (
                      <CategoryNode
                        key={cat.id}
                        category={cat}
                        depth={0}
                        categories={state.categories}
                        todos={state.todos}
                        counts={counts}
                        theme={state.theme}
                        filter="projects"
                        searchQuery={searchQuery}
                        showCompleted={state.showCompleted}
                        todayIso={todayIso}
                        selectedDate={null}
                        pinnedCategoryIds={pinnedCategoryIds}
                        taskCountsByDate={taskCountsByDate}
                        dragPayload={dragPayload}
                        onToggleCollapse={toggleCategoryCollapse}
                        onRequestAddSubcategory={(parentId) =>
                          setModalState({
                            open: true,
                            mode: 'create',
                            parentId,
                            editing: null,
                          })
                        }
                        onRequestEditCategory={(category) =>
                          setModalState({
                            open: true,
                            mode: 'edit',
                            parentId: category.parentId,
                            editing: category,
                          })
                        }
                        onDeleteCategory={deleteCategory}
                        onAddTodoInline={(categoryId, title, priority = 'none') =>
                          addTodo({
                            title,
                            categoryId,
                            priority,
                            dueDate: null,
                          })
                        }
                        onToggleTodo={toggleTodo}
                        onUpdateTodo={updateTodo}
                        onDeleteTodo={deleteTodo}
                        onOpenContextModal={(t, anchor) =>
                          setContextTarget(
                            t.type === 'todo'
                              ? { type: 'todo', todoId: t.todo.id, anchor }
                              : { type: 'category', categoryId: t.category.id, anchor }
                          )
                        }
                        onDragStartTodo={(id) => setDragPayload({ type: 'todo', id })}
                        onDragStartCategory={(id) => setDragPayload({ type: 'category', id })}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setTodayDropActive(false);
                          setRootPromoteActive(false);
                        }}
                        onDropTodoOnRow={handleDropTodoOnRow}
                        onDropTodoOnCategory={handleDropTodoOnCategory}
                        onDropCategoryOnCategory={handleDropCategoryOnCategory}
                      />
                    ))}
                  </AnimatePresence>
                </div>

                {state.categories.length === 0 && (
                  <div className="glass-panel flex flex-col items-center gap-2.5 rounded-2xl px-6 py-8 text-center">
                    <PixelEmptyStateArt />
                    <p className="text-xs text-[var(--text-muted)]">No projects yet</p>
                  </div>
                )}
              </motion.section>
            ) : (
              /* MERGED DATE/TODAY VIEW */
              <div className="space-y-2.5">
                {/* Today (Uncategorized) Zone */}
                {hasTodaySection && (
                  <section
                    aria-label="Today uncategorized tasks"
                    data-testid="today-section"
                    onDragOver={(e) => {
                      if (dragPayload?.type !== 'todo') return;
                      e.preventDefault();
                      setTodayDropActive(true);
                    }}
                    onDragLeave={() => setTodayDropActive(false)}
                    onDrop={(e) => {
                      if (dragPayload?.type !== 'todo') return;
                      e.preventDefault();
                      handleDropTodoOnCategory(null);
                    }}
                    className="glass-panel specular-rim rounded-2xl p-2 transition-shadow duration-150 sm:p-2.5"
                    style={{
                      boxShadow: todayDropActive
                        ? 'inset 0 0 0 1.5px var(--chrome-solid)'
                        : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({ ...prev, todayCollapsed: !prev.todayCollapsed }))
                      }
                      aria-expanded={!state.todayCollapsed}
                      className="flex min-h-[38px] w-full items-center gap-2 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-[var(--glass-surface-hover)]"
                    >
                      <ChevronRight
                        className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 ${
                          state.todayCollapsed ? '' : 'rotate-90'
                        }`}
                      />
                      <span
                        className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--chrome-soft)] text-[var(--text-primary)]"
                        aria-hidden="true"
                      >
                        <Sun className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className="font-display text-[15px] font-semibold tracking-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Today
                      </span>
                      <span className="ml-auto font-mono text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                        {uncategorizedTodos.filter((t) => !t.completed).length} pending
                      </span>
                    </button>

                    <AnimatePresence initial={false}>
                      {!state.todayCollapsed && (
                        <motion.div
                          initial={{ opacity: 0, height: 0, overflow: 'hidden' }}
                          animate={{
                            opacity: 1,
                            height: 'auto',
                            transitionEnd: { overflow: 'visible' },
                          }}
                          exit={{ opacity: 0, height: 0, overflow: 'hidden' }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <div className="mt-1 space-y-1 px-0.5 pb-1">
                            <AnimatePresence initial={false}>
                              {uncategorizedTodos.map((todo) => (
                                <TodoRow
                                  key={todo.id}
                                  todo={todo}
                                  categories={state.categories}
                                  theme={state.theme}
                                  dragPayload={dragPayload}
                                  taskCountsByDate={taskCountsByDate}
                                  onToggleComplete={toggleTodo}
                                  onUpdateTodo={updateTodo}
                                  onDeleteTodo={deleteTodo}
                                  onOpenContextModal={(t, anchor) =>
                                    setContextTarget({ type: 'todo', todoId: t.id, anchor })
                                  }
                                  onDragStartTodo={(id) => setDragPayload({ type: 'todo', id })}
                                  onDragEnd={() => {
                                    setDragPayload(null);
                                    setTodayDropActive(false);
                                    setRootPromoteActive(false);
                                  }}
                                  onDropTodoOnRow={handleDropTodoOnRow}
                                />
                              ))}
                            </AnimatePresence>

                            {uncategorizedTodos.length === 0 && (
                              <div className="flex items-center gap-3 px-3 py-2.5 text-xs text-[var(--text-muted)]">
                                <PixelEmptyStateArt className="h-8 w-12 shrink-0" />
                                <span>None</span>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                )}

                {/* Infinite Nested Categories & Subcategories Tree */}
                <section aria-label="Categories" className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {visibleRootCategories.map((cat) => (
                      <CategoryNode
                        key={cat.id}
                        category={cat}
                        depth={0}
                        categories={state.categories}
                        todos={state.todos}
                        counts={counts}
                        theme={state.theme}
                        filter={filter}
                        searchQuery={searchQuery}
                        showCompleted={state.showCompleted}
                        todayIso={todayIso}
                        selectedDate={isDatedView ? activeDateIso : null}
                        pinnedCategoryIds={pinnedCategoryIds}
                        taskCountsByDate={taskCountsByDate}
                        dragPayload={dragPayload}
                        onToggleCollapse={toggleCategoryCollapse}
                        onRequestAddSubcategory={(parentId) =>
                          setModalState({
                            open: true,
                            mode: 'create',
                            parentId,
                            editing: null,
                          })
                        }
                        onRequestEditCategory={(category) =>
                          setModalState({
                            open: true,
                            mode: 'edit',
                            parentId: category.parentId,
                            editing: category,
                          })
                        }
                        onDeleteCategory={deleteCategory}
                        onAddTodoInline={(categoryId, title, priority = 'none') =>
                          addTodo({
                            title,
                            categoryId,
                            priority,
                            dueDate: isDatedView ? activeDateIso : null,
                          })
                        }
                        onToggleTodo={toggleTodo}
                        onUpdateTodo={updateTodo}
                        onDeleteTodo={deleteTodo}
                        onOpenContextModal={(t, anchor) =>
                          setContextTarget(
                            t.type === 'todo'
                              ? { type: 'todo', todoId: t.todo.id, anchor }
                              : { type: 'category', categoryId: t.category.id, anchor }
                          )
                        }
                        onDragStartTodo={(id) => setDragPayload({ type: 'todo', id })}
                        onDragStartCategory={(id) => setDragPayload({ type: 'category', id })}
                        onDragEnd={() => {
                          setDragPayload(null);
                          setTodayDropActive(false);
                          setRootPromoteActive(false);
                        }}
                        onDropTodoOnRow={handleDropTodoOnRow}
                        onDropTodoOnCategory={handleDropTodoOnCategory}
                        onDropCategoryOnCategory={handleDropCategoryOnCategory}
                      />
                    ))}
                  </AnimatePresence>

                  {state.categories.length === 0 && (
                    <div className="glass-panel flex flex-col items-center gap-2.5 rounded-2xl px-6 py-8 text-center">
                      <PixelEmptyStateArt />
                      <p className="text-xs text-[var(--text-muted)]">No categories yet</p>
                      <button
                        type="button"
                        onClick={() =>
                          setModalState({
                            open: true,
                            mode: 'create',
                            parentId: null,
                            editing: null,
                          })
                        }
                        className="flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold"
                        style={{
                          backgroundColor: accentColor,
                          color:
                            state.theme === 'dark'
                              ? 'var(--accent-pistachio-ink)'
                              : 'var(--accent-cherry-ink)',
                        }}
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        <span>New category</span>
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}
          </main>
        </div>

        {/* Floating Icon-Only Glassmorphism Bottom Navigation: Date · Home · Projects · Focus */}
        <BottomNavDock
          activeTab={filter}
          theme={state.theme}
          onSelectTab={handleSelectNavTab}
        />

        {/* Category Create / Edit Modal */}
        <CategoryModal
          open={modalState.open}
          mode={modalState.mode}
          initialParentId={modalState.parentId}
          editingCategory={modalState.editing}
          categories={state.categories}
          theme={state.theme}
          onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
          onSubmit={handleCategorySubmit}
        />

        {/* Long-Press / Right-Click Contextual Action Modal */}
        <ContextActionModal
          target={contextTarget}
          categories={state.categories}
          todos={state.todos}
          counts={counts}
          theme={state.theme}
          taskCountsByDate={taskCountsByDate}
          onClose={() => setContextTarget(null)}
          onToggleTodo={toggleTodo}
          onUpdateTodo={updateTodo}
          onDeleteTodo={deleteTodo}
          onAddTodo={addTodo}
          onToggleCategoryCollapse={toggleCategoryCollapse}
          onRequestAddSubcategory={(parentId) =>
            setModalState({
              open: true,
              mode: 'create',
              parentId,
              editing: null,
            })
          }
          onRequestEditCategory={(category) =>
            setModalState({
              open: true,
              mode: 'edit',
              parentId: category.parentId,
              editing: category,
            })
          }
          onMoveCategory={(draggedId, targetId, position) =>
            setState((prev) => ({
              ...prev,
              categories: moveCategory(prev.categories, draggedId, targetId, position),
            }))
          }
          onDeleteCategory={deleteCategory}
        />

        {/* Creative Card-to-Tile Docking Flight Animation Overlay */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {dateFlight && (
                <motion.div
                  key={dateFlight.id}
                  initial={{
                    x: dateFlight.fromX - dateFlight.fromW / 2,
                    y: dateFlight.fromY - dateFlight.fromH / 2,
                    width: dateFlight.fromW,
                    height: dateFlight.fromH,
                    opacity: 0.95,
                    borderRadius: 16,
                    scale: 1,
                  }}
                  animate={{
                    x: dateFlight.toX - 19,
                    y: dateFlight.toY - 20,
                    width: 38,
                    height: 40,
                    opacity: [0.95, 1, 0],
                    borderRadius: 12,
                    scale: [1, 0.92, 1.05],
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none fixed left-0 top-0 z-50 flex items-center justify-center border font-mono text-[11px] font-bold shadow-lg"
                  style={{
                    backgroundColor: 'var(--chrome-solid)',
                    color: 'var(--chrome-ink)',
                    borderColor: 'var(--border-specular)',
                  }}
                >
                  <span className="truncate px-1.5">{dateFlight.label}</span>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Quiet Floating Undo Toast — positioned cleanly above the bottom nav dock */}
        <AnimatePresence>
          {undoEntry && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="glass-panel-strong fixed left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl px-4 py-2.5 text-xs font-medium whitespace-nowrap"
              style={{
                color: 'var(--text-primary)',
                bottom: 'calc(5rem + var(--kroma-safe-bottom))',
              }}
            >
              <span>{undoEntry.label}</span>
              <button
                type="button"
                onClick={handleUndo}
                className="flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition-colors"
                style={{
                  backgroundColor: 'var(--chrome-solid)',
                  color: 'var(--chrome-ink)',
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Undo</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
