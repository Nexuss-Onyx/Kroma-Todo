import type { ThemeMode } from '../types';

/**
 * Calm, distinctive monochrome chromium canvas:
 * A solid charcoal / mist base with one steady dual-cadence dot lattice.
 */
export function AmbientBackdrop({ theme }: { theme: ThemeMode }) {
  const isDark = theme === 'dark';
  const minorDot = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 22, 26, 0.14)';
  const majorDot = isDark ? 'rgba(255, 255, 255, 0.30)' : 'rgba(20, 22, 26, 0.28)';
  const patternId = isDark ? 'kroma-dot-lattice-dark' : 'kroma-dot-lattice-light';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Solid flat Chromium canvas */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      />

      {/* Crisp uniform dual-cadence monochrome dot lattice */}
      <svg className="pixel-art absolute inset-0 h-full w-full">
        <defs>
          <pattern id={patternId} width="48" height="48" patternUnits="userSpaceOnUse">
            <circle cx="8" cy="8" r="1.2" fill={majorDot} />
            <circle cx="24" cy="8" r="0.9" fill={minorDot} />
            <circle cx="40" cy="8" r="0.9" fill={minorDot} />

            <circle cx="8" cy="24" r="0.9" fill={minorDot} />
            <circle cx="24" cy="24" r="0.9" fill={minorDot} />
            <circle cx="40" cy="24" r="0.9" fill={minorDot} />

            <circle cx="8" cy="40" r="0.9" fill={minorDot} />
            <circle cx="24" cy="40" r="0.9" fill={minorDot} />
            <circle cx="40" cy="40" r="0.9" fill={minorDot} />
          </pattern>
        </defs>
        <rect x="0" y="0" width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}
