import type { CategoryAccentId, CategoryIconId, Priority } from '../types';

export interface AccentMeta {
  id: CategoryAccentId;
  label: string;
  swatch: string;
  darkText: string;
  lightText: string;
  softBgDark: string;
  softBgLight: string;
}

/**
 * Calm monochrome chromium tonal steps (IDs preserved for localStorage compatibility).
 */
export const ACCENT_LIST: AccentMeta[] = [
  {
    id: 'pistachio',
    label: 'Pure',
    swatch: '#e8eaee',
    darkText: '#f0f1f4',
    lightText: '#14161a',
    softBgDark: 'rgba(255, 255, 255, 0.11)',
    softBgLight: 'rgba(20, 22, 26, 0.10)',
  },
  {
    id: 'cherry',
    label: 'Silver',
    swatch: '#c2c6ce',
    darkText: '#d6d9df',
    lightText: '#262930',
    softBgDark: 'rgba(255, 255, 255, 0.09)',
    softBgLight: 'rgba(20, 22, 26, 0.08)',
  },
  {
    id: 'cyan',
    label: 'Mist',
    swatch: '#9ea3ad',
    darkText: '#c0c4cc',
    lightText: '#353942',
    softBgDark: 'rgba(255, 255, 255, 0.08)',
    softBgLight: 'rgba(20, 22, 26, 0.07)',
  },
  {
    id: 'sage',
    label: 'Ash',
    swatch: '#7c818c',
    darkText: '#b0b4bd',
    lightText: '#444954',
    softBgDark: 'rgba(255, 255, 255, 0.07)',
    softBgLight: 'rgba(20, 22, 26, 0.065)',
  },
  {
    id: 'amber',
    label: 'Graphite',
    swatch: '#575c66',
    darkText: '#a0a5b0',
    lightText: '#4f5561',
    softBgDark: 'rgba(255, 255, 255, 0.065)',
    softBgLight: 'rgba(20, 22, 26, 0.06)',
  },
  {
    id: 'slate',
    label: 'Charcoal',
    swatch: '#343840',
    darkText: '#c8cbd2',
    lightText: '#202329',
    softBgDark: 'rgba(255, 255, 255, 0.08)',
    softBgLight: 'rgba(20, 22, 26, 0.09)',
  },
];

export const ACCENT_MAP: Record<CategoryAccentId, AccentMeta> = ACCENT_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryAccentId, AccentMeta>
);

export const CATEGORY_ICONS: { id: CategoryIconId; label: string }[] = [
  { id: 'cube', label: 'Cube' },
  { id: 'frame', label: 'Frame' },
  { id: 'spark', label: 'Lens' },
  { id: 'grid', label: 'Grid' },
  { id: 'bolt', label: 'Bolt' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'disc', label: 'Disc' },
  { id: 'flag', label: 'Flag' },
  { id: 'star', label: 'Star' },
  { id: 'code', label: 'Code' },
];

/**
 * Calm monochrome luminance priority scale — zero rainbow noise.
 */
export const PRIORITY_META: Record<
  Priority,
  { label: string; short: string; colorDark: string; colorLight: string }
> = {
  none: { label: 'No priority', short: 'None', colorDark: '#5b606b', colorLight: '#9ca3af' },
  low: { label: 'Low', short: 'Low', colorDark: '#7c818c', colorLight: '#737882' },
  medium: { label: 'Medium', short: 'Med', colorDark: '#a6abb5', colorLight: '#4e545e' },
  high: { label: 'High', short: 'High', colorDark: '#d8dbe0', colorLight: '#282b33' },
  urgent: { label: 'Urgent', short: 'Urgent', colorDark: '#ffffff', colorLight: '#0f1115' },
};
