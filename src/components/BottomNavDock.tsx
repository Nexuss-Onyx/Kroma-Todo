import { motion } from 'framer-motion';
import { CalendarDays, Flame, FolderKanban, Home } from 'lucide-react';
import type { FilterMode, ThemeMode } from '../types';

interface BottomNavDockProps {
  activeTab: FilterMode;
  theme: ThemeMode;
  onSelectTab: (tab: 'scheduled' | 'all' | 'projects' | 'high') => void;
}

/**
 * Icon-only floating glassmorphism bottom dock:
 * Date · Home · Projects · Focus
 */
export function BottomNavDock({ activeTab, theme, onSelectTab }: BottomNavDockProps) {
  const items: {
    id: 'scheduled' | 'all' | 'projects' | 'high';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: 'scheduled', label: 'Date and Today', icon: <CalendarDays className="h-[18px] w-[18px]" /> },
    { id: 'all', label: 'Home', icon: <Home className="h-[18px] w-[18px]" /> },
    { id: 'projects', label: 'Projects', icon: <FolderKanban className="h-[18px] w-[18px]" /> },
    { id: 'high', label: 'Focus', icon: <Flame className="h-[18px] w-[18px]" /> },
  ];

  const isSelected = (id: 'scheduled' | 'all' | 'projects' | 'high') => {
    if (id === 'scheduled') return activeTab === 'scheduled' || activeTab === 'today';
    return activeTab === id;
  };

  return (
    <nav
      aria-label="Primary navigation"
      data-testid="bottom-nav-dock"
      className="glass-panel-strong specular-rim fixed left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full p-1.5"
      style={{ bottom: 'calc(1rem + var(--kroma-safe-bottom))' }}
    >
      {items.map((item) => {
        const active = isSelected(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            title={item.label}
            data-testid={`nav-${item.id}`}
            className="relative isolate flex h-10 w-12 items-center justify-center rounded-full transition-transform duration-150 active:scale-90 sm:w-[52px]"
            style={{
              color: active
                ? theme === 'dark'
                  ? 'var(--accent-pistachio-ink)'
                  : 'var(--accent-cherry-ink)'
                : 'var(--text-secondary)',
            }}
          >
            {active && (
              <motion.span
                layoutId="bottom-nav-pill"
                transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                className="absolute inset-0 z-0 rounded-full"
                style={{
                  backgroundColor:
                    theme === 'dark' ? 'var(--accent-pistachio)' : 'var(--accent-cherry)',
                  boxShadow:
                    theme === 'dark'
                      ? '0 4px 16px rgba(244, 240, 168, 0.34)'
                      : '0 4px 16px rgba(166, 0, 67, 0.36)',
                }}
              />
            )}
            <span className="relative z-10 flex items-center justify-center">{item.icon}</span>
          </button>
        );
      })}
    </nav>
  );
}
