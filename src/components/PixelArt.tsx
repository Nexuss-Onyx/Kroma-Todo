import { motion } from 'framer-motion';
import {
  Aperture,
  Box,
  Check,
  Code2,
  Disc3,
  Flag,
  GripVertical,
  LayoutGrid,
  LayoutPanelTop,
  Leaf,
  Moon,
  SignalHigh,
  SignalLow,
  SignalMedium,
  Star,
  Sun,
  Zap,
} from 'lucide-react';
import type { CategoryIconId, Priority, ThemeMode } from '../types';

/**
 * Brand emblem inspired by the rounded cross / notch mark from the Pistachio & Cherry palette reference,
 * finished with a delicate diagonal enamel sheen.
 */
export function KromaEmblem({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={`${className} drop-shadow-[0_2px_6px_rgba(166,0,67,0.28)]`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kroma-sheen" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
          <stop offset="42%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="9.5"
        fill="var(--accent-pistachio)"
        stroke="var(--accent-pistachio-border)"
        strokeWidth="1"
      />
      <rect x="1" y="1" width="30" height="30" rx="9.5" fill="url(#kroma-sheen)" />
      <path
        d="M16 6.2C18.32 6.2 20.2 8.08 20.2 10.4V11.8H21.6C23.92 11.8 25.8 13.68 25.8 16C25.8 18.32 23.92 20.2 21.6 20.2H20.2V21.6C20.2 23.92 18.32 25.8 16 25.8C13.68 25.8 11.8 23.92 11.8 21.6V20.2H8.1L10.9 16L8.1 11.8H11.8V10.4C11.8 8.08 13.68 6.2 16 6.2Z"
        fill="var(--accent-cherry)"
      />
      <circle cx="20.2" cy="16" r="2.2" fill="var(--accent-pistachio)" />
    </svg>
  );
}

/**
 * Normal, crisp, modern Lucide category icons.
 */
export function PixelCategoryIcon({
  icon,
  color = 'currentColor',
  className = 'w-3.5 h-3.5',
}: {
  icon: CategoryIconId;
  color?: string;
  className?: string;
}) {
  const props = {
    className: `shrink-0 ${className}`,
    strokeWidth: 1.9,
    style: { color },
    'aria-hidden': true as const,
  };

  switch (icon) {
    case 'cube':
      return <Box {...props} />;
    case 'frame':
      return <LayoutPanelTop {...props} />;
    case 'spark':
      return <Aperture {...props} />;
    case 'grid':
      return <LayoutGrid {...props} />;
    case 'bolt':
      return <Zap {...props} />;
    case 'leaf':
      return <Leaf {...props} />;
    case 'disc':
      return <Disc3 {...props} />;
    case 'flag':
      return <Flag {...props} />;
    case 'star':
      return <Star {...props} />;
    case 'code':
      return <Code2 {...props} />;
    default:
      return <Box {...props} />;
  }
}

/**
 * Sleek modern vector priority indicators (signal bars + crisp Zap for urgent).
 */
export function PixelPriorityMark({
  priority,
  color = 'currentColor',
  className = 'w-3.5 h-3.5',
}: {
  priority: Priority;
  color?: string;
  className?: string;
}) {
  const style = { color };

  switch (priority) {
    case 'low':
      return (
        <SignalLow
          className={`shrink-0 ${className}`}
          strokeWidth={2.4}
          style={style}
          aria-hidden="true"
        />
      );
    case 'medium':
      return (
        <SignalMedium
          className={`shrink-0 ${className}`}
          strokeWidth={2.4}
          style={style}
          aria-hidden="true"
        />
      );
    case 'high':
      return (
        <SignalHigh
          className={`shrink-0 ${className}`}
          strokeWidth={2.5}
          style={style}
          aria-hidden="true"
        />
      );
    case 'urgent':
      return (
        <Zap
          className={`shrink-0 ${className}`}
          strokeWidth={2.2}
          fill="currentColor"
          style={style}
          aria-hidden="true"
        />
      );
    case 'none':
    default:
      return (
        <span
          aria-hidden="true"
          className="inline-block h-[5px] w-[5px] shrink-0 rounded-full opacity-55"
          style={{ backgroundColor: color }}
        />
      );
  }
}

/**
 * Clean modern animated checkmark glyph.
 */
export function PixelCheckGlyph({
  className = 'w-3 h-3',
  color = 'currentColor',
}: {
  className?: string;
  color?: string;
}) {
  return (
    <Check
      className={className}
      strokeWidth={3}
      style={{ color }}
      aria-hidden="true"
    />
  );
}

/**
 * Crisp modern Sun / Moon toggle icon.
 */
export function PixelThemeGlyph({
  theme,
  className = 'w-4 h-4',
}: {
  theme: ThemeMode;
  className?: string;
}) {
  return theme === 'dark' ? (
    <Sun className={className} strokeWidth={1.9} aria-hidden="true" />
  ) : (
    <Moon className={className} strokeWidth={1.9} aria-hidden="true" />
  );
}

/**
 * Sleek modern drag grip icon.
 */
export function PixelGripGlyph({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <GripVertical className={className} strokeWidth={2} aria-hidden="true" />
  );
}

/**
 * Subtle creative pixel-dust burst radiated around the checkbox upon completing a task.
 */
export function PixelSparkBurst({ active, theme }: { active: boolean; theme: ThemeMode }) {
  if (!active) return null;
  const palette =
    theme === 'dark'
      ? ['#f4f4f5', '#c4c7ce', '#8b909a', '#ffffff']
      : ['#14161a', '#4b5563', '#6b7280', '#181a1f'];
  const vectors = [
    { x: -13, y: -11 },
    { x: 0, y: -16 },
    { x: 13, y: -11 },
    { x: 16, y: 0 },
    { x: 12, y: 12 },
    { x: 0, y: 15 },
    { x: -12, y: 12 },
    { x: -16, y: 0 },
  ];

  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      {vectors.map((v, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
          animate={{ x: v.x, y: v.y, scale: 0.4, opacity: 0 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="absolute h-[3px] w-[3px]"
          style={{ backgroundColor: palette[i % palette.length] }}
        />
      ))}
    </span>
  );
}

/**
 * Calm monochrome pixel-art miniature diorama for empty states.
 */
export function PixelEmptyStateArt({ className = 'w-28 h-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 26" className={`pixel-art ${className}`} aria-hidden="true">
      <rect x="2" y="20" width="36" height="1" fill="var(--border-strong)" />
      <rect x="6" y="22" width="1" height="1" fill="var(--text-muted)" opacity="0.35" />
      <rect x="10" y="22" width="1" height="1" fill="var(--text-muted)" opacity="0.25" />
      <rect x="14" y="22" width="1" height="1" fill="var(--text-primary)" opacity="0.35" />
      <rect x="18" y="22" width="1" height="1" fill="var(--text-muted)" opacity="0.3" />
      <rect x="22" y="22" width="1" height="1" fill="var(--text-secondary)" opacity="0.35" />
      <rect x="26" y="22" width="1" height="1" fill="var(--text-muted)" opacity="0.35" />
      <rect x="30" y="22" width="1" height="1" fill="var(--text-muted)" opacity="0.25" />
      <rect x="34" y="22" width="1" height="1" fill="var(--text-primary)" opacity="0.25" />

      <rect x="28" y="3" width="3" height="1" fill="var(--text-primary)" opacity="0.65" />
      <rect x="27" y="4" width="2" height="1" fill="var(--text-primary)" opacity="0.72" />
      <rect x="27" y="5" width="2" height="1" fill="var(--text-primary)" opacity="0.78" />
      <rect x="28" y="6" width="3" height="1" fill="var(--text-primary)" opacity="0.65" />

      <rect x="17" y="15" width="6" height="5" fill="var(--text-muted)" opacity="0.45" />
      <rect x="16" y="16" width="8" height="3" fill="var(--text-muted)" opacity="0.3" />
      <rect x="18" y="14" width="4" height="1" fill="var(--text-secondary)" opacity="0.55" />
      <rect x="19" y="11" width="2" height="3" fill="var(--text-secondary)" opacity="0.75" />
      <rect x="17" y="10" width="2" height="2" fill="var(--text-muted)" opacity="0.65" />
      <rect x="21" y="9" width="2" height="2" fill="var(--text-primary)" opacity="0.75" />
      <rect x="20" y="8" width="1" height="1" fill="var(--text-primary)" opacity="0.85" />

      <rect x="7" y="8" width="1" height="1" fill="var(--text-muted)" opacity="0.45" />
      <rect x="11" y="5" width="1" height="1" fill="var(--text-primary)" opacity="0.4" />
      <rect x="6" y="15" width="1" height="1" fill="var(--text-secondary)" opacity="0.4" />
      <rect x="33" y="12" width="1" height="1" fill="var(--text-muted)" opacity="0.45" />
      <rect x="31" y="16" width="1" height="1" fill="var(--text-primary)" opacity="0.35" />
    </svg>
  );
}
