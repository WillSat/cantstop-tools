import type { BranchDirection } from '../../lib/mindmapTree';
import { t } from '../../lib/i18n';
import { MINDMAP_THEMES } from '../../lib/mindmap';
import type { ZoomMode } from './MindMapSettingsPanel';

export type ViewMode = 'canvas' | 'outline';

export const TOP_BAR_GLASS_ALPHA = 0.72;
export const ZOOM_MODE_KEY = 'cantstop-mindmap-zoom-mode-v2';
export const BRANCH_DIRECTION_KEY = 'cantstop-mindmap-direction';
export const VIEW_MODE_KEY = 'cantstop-mindmap-view-mode';

const IS_MAC_PLATFORM =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const MOD_LABEL = IS_MAC_PLATFORM ? '⌘' : 'Ctrl+';
export const COPY_SHORTCUT = `${MOD_LABEL}C`;
export const PASTE_SHORTCUT = `${MOD_LABEL}V`;

export const IS_SAFARI = (() => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua)) ||
    /CriOS\/|FxiOS\//.test(ua)
  );
})();

function hexToRgb(hex: string): [number, number, number] | null {
  let value = hex.trim().replace(/^#/, '');
  if (value.length === 3) {
    value = value
      .split('')
      .map((character) => character + character)
      .join('');
  }
  if (!/^[0-9a-f]{6}$/i.test(value)) return null;
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

/** Blend the canvas colour with the glass bar so Safari's toolbar matches. */
export function browserTopBarColor(canvasColor: string, dark: boolean): string {
  const canvas = hexToRgb(canvasColor);
  if (!canvas) return canvasColor;
  const glass = dark ? [24, 26, 23] : [255, 255, 255];
  const channels = glass.map((channel, index) =>
    Math.round(channel * TOP_BAR_GLASS_ALPHA + canvas[index] * (1 - TOP_BAR_GLASS_ALPHA)),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function readZoomMode(): ZoomMode {
  try {
    return localStorage.getItem(ZOOM_MODE_KEY) === 'css-zoom' ? 'css-zoom' : 'transform';
  } catch {
    return 'transform';
  }
}

export function readBranchDirection(): BranchDirection {
  try {
    const value = localStorage.getItem(BRANCH_DIRECTION_KEY);
    return value === 'both' || value === 'right' ? value : 'auto';
  } catch {
    return 'auto';
  }
}

export function readViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) === 'outline' ? 'outline' : 'canvas';
  } catch {
    return 'canvas';
  }
}

export function themeHue(index: number): number {
  return MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, index))]?.hue ?? 201;
}

export function themeLabel(index: number): string {
  const theme =
    MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, index))] ?? MINDMAP_THEMES[0];
  return t(theme.name[0], theme.name[1]);
}
