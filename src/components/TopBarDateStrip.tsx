import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Plus, RotateCcw } from 'lucide-react';
import type { ThemeMode } from '../types';
import { getDateStripRange } from '../utils/workspaceLogic';
import { ModernCalendar } from './ModernCalendar';
import { PortalPopover } from './PortalPopover';

interface TopBarDateStripProps {
  todayIso: string;
  selectedDate: string | null;
  stripCenterIso: string;
  theme: ThemeMode;
  taskCountsByDate: Map<string, number>;
  composerOpen: boolean;
  onSelectDate: (iso: string) => void;
  onJumpToDate: (iso: string) => void;
  onToggleComposer: () => void;
}

/**
 * Minimal horizontal 13-day rail (-6 to +6 around center) engineered to live
 * inside the fixed-height top bar without growing header height.
 */
export function TopBarDateStrip({
  todayIso,
  selectedDate,
  stripCenterIso,
  theme,
  taskCountsByDate,
  composerOpen,
  onSelectDate,
  onJumpToDate,
  onToggleComposer,
}: TopBarDateStripProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const centerBtnRef = useRef<HTMLButtonElement>(null);
  const calBtnRef = useRef<HTMLButtonElement>(null);
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);

  const days = getDateStripRange(stripCenterIso, 6, todayIso);

  useEffect(() => {
    const rail = railRef.current;
    const centerBtn = centerBtnRef.current;
    if (!rail || !centerBtn) return;

    const centerRail = () => {
      const targetLeft =
        centerBtn.offsetLeft - rail.clientWidth / 2 + centerBtn.clientWidth / 2;
      rail.scrollLeft = Math.max(0, targetLeft);
    };

    centerRail();
    const raf = requestAnimationFrame(centerRail);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(centerRail) : null;
    ro?.observe(rail);
    window.addEventListener('resize', centerRail);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('resize', centerRail);
    };
  }, [stripCenterIso]);

  const activeFill = 'var(--chrome-solid)';
  const activeInk = 'var(--chrome-ink)';
  const accentText = 'var(--text-primary)';
  const todayRing = theme === 'dark' ? 'rgba(255, 255, 255, 0.28)' : 'rgba(20, 22, 26, 0.28)';
  const isOffTodayWindow = stripCenterIso !== todayIso;

  return (
    <div className="flex h-full w-full items-center gap-1">
      {/* Scrollable 13-day minimal rail */}
      <div
        ref={railRef}
        role="tablist"
        aria-label="Date navigation strip"
        data-testid="topbar-date-rail"
        className="no-scrollbar flex h-full min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1 [mask-image:linear-gradient(to_right,transparent,black_10px,black_calc(100%-10px),transparent)]"
      >
        {days.map((day, idx) => {
          const isSelected = (selectedDate ?? todayIso) === day.iso;
          const isToday = day.offsetFromToday === 0;
          const isCenter = idx === 6;
          const count = taskCountsByDate.get(day.iso) ?? 0;

          return (
            <button
              key={day.iso}
              ref={isCenter ? centerBtnRef : undefined}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={`${day.weekdayShort} ${day.monthShort} ${day.dayNum}${
                isToday ? ' (Today)' : ''
              }${count > 0 ? `, ${count} open` : ''}`}
              onClick={() => onSelectDate(day.iso)}
              className="relative flex h-[40px] min-w-[36px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-xl px-0.5 transition-all duration-150 hover:bg-[var(--glass-surface-hover)] active:scale-95 sm:min-w-[38px] sm:flex-1"
              style={{
                backgroundColor: isSelected ? activeFill : 'transparent',
                color: isSelected
                  ? activeInk
                  : isToday
                  ? 'var(--text-primary)'
                  : 'var(--text-secondary)',
                boxShadow: !isSelected && isToday ? `inset 0 0 0 1px ${todayRing}` : undefined,
              }}
            >
              <span
                className="text-[8.5px] font-semibold uppercase leading-none tracking-tight"
                style={{
                  color: isSelected ? activeInk : isToday ? accentText : 'var(--text-muted)',
                }}
              >
                {day.weekdayShort.slice(0, 2)}
              </span>
              <span className="font-mono text-[11.5px] font-semibold leading-none tabular-nums">
                {day.dayNum}
              </span>
              <span
                aria-hidden="true"
                className="h-[3px] w-[3px] rounded-full transition-opacity"
                style={{
                  backgroundColor: isSelected ? activeInk : accentText,
                  opacity: count > 0 ? 1 : 0,
                }}
              />
            </button>
          );
        })}
      </div>

      <span aria-hidden="true" className="h-6 w-px shrink-0 bg-[var(--border-hairline)]" />

      {/* Minimal right controls inside top bar Date view */}
      <div className="flex shrink-0 items-center gap-0.5">
        {isOffTodayWindow && (
          <button
            type="button"
            onClick={() => onJumpToDate(todayIso)}
            aria-label="Jump back to today"
            title="Today"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)] active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          ref={calBtnRef}
          type="button"
          onClick={() => setCalendarOpen((v) => !v)}
          aria-label="Open calendar picker"
          aria-expanded={calendarOpen}
          title="Pick any date"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95"
          style={{
            backgroundColor: calendarOpen ? 'var(--chrome-soft)' : 'var(--glass-inset)',
            color: 'var(--text-primary)',
          }}
        >
          <CalendarDays className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onToggleComposer}
          aria-label={composerOpen ? 'Close task composer' : 'Add task'}
          aria-expanded={composerOpen}
          title={composerOpen ? 'Close composer' : 'New task'}
          className="flex h-8 w-8 items-center justify-center rounded-xl transition-all hover:bg-[var(--glass-surface-hover)] active:scale-95"
          style={{
            color: composerOpen ? accentText : 'var(--text-primary)',
            backgroundColor: composerOpen ? 'var(--glass-surface-hover)' : 'transparent',
          }}
        >
          <Plus
            className={`h-4 w-4 transition-transform duration-200 ${composerOpen ? 'rotate-45' : ''}`}
          />
        </button>
      </div>

      {/* Portaled Calendar Picker so it never clips inside the sliding top bar */}
      <PortalPopover
        open={calendarOpen}
        anchorRef={calBtnRef}
        onClose={closeCalendar}
        align="right"
      >
        <ModernCalendar
          selectedDate={selectedDate ?? todayIso}
          todayIso={todayIso}
          theme={theme}
          taskCountsByDate={taskCountsByDate}
          onSelect={(iso) => {
            if (iso) {
              onJumpToDate(iso);
            }
            closeCalendar();
          }}
        />
      </PortalPopover>
    </div>
  );
}
