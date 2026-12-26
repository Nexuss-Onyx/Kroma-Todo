import { Cloud, CloudOff, Loader2 } from 'lucide-react';
import type { CloudSyncStatus } from '../utils/cloudSync';

interface CloudSyncIndicatorProps {
  status: CloudSyncStatus;
  onRetry: () => void;
  tabIndex?: number;
}

/**
 * Tiny monochrome chromium save/sync status button:
 * - queued: crisp circular loading indicator
 * - synced: cloud icon with crisp internal checkmark tick
 * - waiting (save failed while online): calm plain cloud icon (no X or warning), clickable to retry
 * - offline: cloud-slashed offline indicator, clickable to retry
 */
export function CloudSyncIndicator({ status, onRetry, tabIndex = 0 }: CloudSyncIndicatorProps) {
  const label =
    status === 'offline'
      ? 'Offline — tap to retry sync'
      : status === 'queued'
      ? 'Syncing changes — tap to flush'
      : status === 'waiting'
      ? 'Saved locally — tap to retry cloud sync'
      : 'Synced';

  return (
    <button
      type="button"
      onClick={onRetry}
      aria-label={label}
      title={label}
      data-testid="cloud-sync-indicator"
      data-sync-status={status}
      tabIndex={tabIndex}
      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] active:scale-90"
    >
      {status === 'offline' ? (
        <CloudOff className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
      ) : status === 'queued' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
      ) : status === 'synced' ? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5"
          aria-hidden="true"
        >
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          <path d="m9.5 13.8 1.9 1.9 3.6-3.7" strokeWidth={2.1} />
        </svg>
      ) : (
        <Cloud className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
      )}
    </button>
  );
}
