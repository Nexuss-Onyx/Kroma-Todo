import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ThemeMode } from '../types';
import { addDaysIso, buildCalendarMonthGrid } from '../utils/workspaceLogic';

interface ModernCalendarProps {
  selectedDate: string | null;
  todayIso: string;
  theme: ThemeMode;
  taskCountsByDate?: Map<string, number>;
  allowClear?: boolean;
  onSelect: (iso: string | null) => void;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function ModernCalendar({
  selectedDate,
  todayIso,
  theme,
  taskCountsByDate,
  allowClear = true,
  onSelect,
}: ModernCalendarProps) {
  const initialIso = selectedDate ?? todayIso;
  const [viewYear, setViewYear] = useState(() => Number(initialIso.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(() => Number(initialIso.slice(5, 7)) - 1);

  useEffect(() => {
    const anchor = selectedDate ?? todayIso;
    setViewYear(Number(anchor.slice(0, 4)));
    setViewMonth(Number(anchor.slice(5, 7)) - 1);
  }, [selectedDate, todayIso]);

  const cells = buildCalendarMonthGrid(viewYear, viewMonth);
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const activeFill = 'var(--chrome-solid)';
  const activeInk = 'var(--chrome-ink)';
  const todayRing = theme === 'dark' ? 'rgba(255, 255, 255, 0.34)' : 'rgba(20, 22, 26, 0.34)';
  const dotColor = 'var(--text-primary)';

  return (
    <div
      className="w-[276px] select-none rounded-2xl p-3"
      role="group"
      aria-label={`Calendar for ${monthLabel}`}
    >
      {/* Header: Month + Year & Crisp Prev/Next */}
      <div className="mb-2.5 flex items-center justify-between gap-2 px-0.5">
        <span
          className="font-display text-sm font-semibold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          {monthLabel}
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Weekday Row */}
      <div className="mb-1 grid grid-cols-7 text-center">
        {WEEKDAYS.map((wd) => (
          <span
            key={wd}
            className="py-1 font-mono text-[10px] font-medium text-[var(--text-muted)]"
          >
            {wd}
          </span>
        ))}
      </div>

      {/* 6x7 Day Grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((cell) => {
          const isSelected = selectedDate === cell.iso;
          const isToday = cell.iso === todayIso;
          const count = taskCountsByDate?.get(cell.iso) ?? 0;

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => onSelect(cell.iso)}
              aria-label={`${cell.iso}${isToday ? ' (Today)' : ''}${count > 0 ? `, ${count} open` : ''}`}
              aria-pressed={isSelected}
              className="relative flex h-8 w-full flex-col items-center justify-center rounded-lg font-mono text-[11.5px] font-medium tabular-nums transition-all duration-150 hover:bg-[var(--glass-surface-hover)] active:scale-95"
              style={{
                backgroundColor: isSelected ? activeFill : 'transparent',
                color: isSelected
                  ? activeInk
                  : cell.inMonth
                  ? 'var(--text-primary)'
                  : 'var(--text-muted)',
                opacity: !isSelected && !cell.inMonth ? 0.42 : 1,
                boxShadow: !isSelected && isToday ? `inset 0 0 0 1px ${todayRing}` : undefined,
              }}
            >
              <span>{cell.dayNum}</span>
              {count > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-[3px] h-[3px] w-[3px] rounded-full"
                  style={{ backgroundColor: isSelected ? activeInk : dotColor }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Quick Footer Actions */}
      <div className="mt-2.5 flex items-center justify-between gap-1 border-t border-[var(--border-hairline)] pt-2">
        <div className="flex items-center gap-1">
          {[
            { label: 'Today', value: todayIso },
            { label: 'Tmrw', value: addDaysIso(todayIso, 1) },
            { label: '+7d', value: addDaysIso(todayIso, 7) },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelect(preset.value)}
              className="h-7 rounded-lg px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {allowClear && selectedDate && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Clear date"
            className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--glass-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </div>
  );
}
