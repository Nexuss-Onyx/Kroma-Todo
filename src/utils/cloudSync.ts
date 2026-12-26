import type { WorkspaceState } from '../types';

export type CloudSyncStatus = 'queued' | 'synced' | 'waiting' | 'offline';

export interface CloudWorkspacePayload {
  state: WorkspaceState | null;
  updatedAt: string | null;
  revision: number;
  clientId?: string | null;
}

export const SYNC_PENDING_KEY = 'kroma.sync.pending.v1';
export const SYNC_REV_KEY = 'kroma.sync.revision.v1';
export const DEFAULT_CLOUD_ORIGIN = 'https://kroma-todo.wasmer.app';

export const SYNC_CLIENT_ID = `cli_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;

export function isNativeTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return (
    '__TAURI_INTERNALS__' in window ||
    '__TAURI__' in window ||
    proto === 'tauri:' ||
    proto === 'asset:' ||
    host === 'tauri.localhost'
  );
}

export function getSyncApiBase(): string {
  const configured = import.meta.env.VITE_SYNC_ORIGIN;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  if (isNativeTauriRuntime()) {
    return DEFAULT_CLOUD_ORIGIN;
  }
  return '';
}

export function isValidWorkspaceState(raw: unknown): raw is WorkspaceState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Partial<WorkspaceState>;
  return Array.isArray(obj.categories) && Array.isArray(obj.todos);
}

export function normalizeWorkspaceState(raw: Partial<WorkspaceState>): WorkspaceState {
  return {
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    todos: Array.isArray(raw.todos) ? raw.todos : [],
    theme: raw.theme === 'light' ? 'light' : 'dark',
    showCompleted: typeof raw.showCompleted === 'boolean' ? raw.showCompleted : true,
    todayCollapsed: typeof raw.todayCollapsed === 'boolean' ? raw.todayCollapsed : true,
  };
}

export function getStoredPendingSync(): boolean {
  try {
    return window.localStorage.getItem(SYNC_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function setStoredPendingSync(pending: boolean): void {
  try {
    if (pending) {
      window.localStorage.setItem(SYNC_PENDING_KEY, '1');
    } else {
      window.localStorage.removeItem(SYNC_PENDING_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getStoredRevision(): number {
  try {
    const raw = window.localStorage.getItem(SYNC_REV_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function setStoredRevision(revision: number): void {
  try {
    window.localStorage.setItem(SYNC_REV_KEY, String(revision));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchCloudWorkspace(
  apiBase: string,
  signal?: AbortSignal
): Promise<CloudWorkspacePayload | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${apiBase}/api/workspace`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    const data = (await res.json()) as {
      state?: Partial<WorkspaceState> | null;
      updatedAt?: string | null;
      revision?: number;
      clientId?: string | null;
    };
    return {
      state:
        data.state && isValidWorkspaceState(data.state)
          ? normalizeWorkspaceState(data.state)
          : null,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      revision:
        typeof data.revision === 'number' && Number.isFinite(data.revision) ? data.revision : 0,
      clientId: typeof data.clientId === 'string' ? data.clientId : null,
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}

export async function pushCloudWorkspace(
  apiBase: string,
  state: WorkspaceState,
  signal?: AbortSignal
): Promise<{ ok: true; updatedAt: string; revision: number }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const res = await fetch(`${apiBase}/api/workspace`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, clientId: SYNC_CLIENT_ID }),
      keepalive: true,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as { ok?: boolean; updatedAt?: string; revision?: number };
    return {
      ok: true,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      revision:
        typeof data.revision === 'number' && Number.isFinite(data.revision) ? data.revision : 0,
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onAbort);
  }
}
