import { converter, formatHex, parse, type Color } from 'culori';

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface ColorFormats {
  hex: string;
  rgb: string;
  hsl: string;
  hsv: string;
  cmyk: string;
  lab: string;
  lch: string;
  oklch: string;
}

export type HarmonyId = 'same' | 'complementary' | 'split' | 'triadic' | 'square';

export interface HarmonyDefinition {
  id: HarmonyId;
  label: readonly [string, string];
  description: readonly [string, string];
  offsets: number[];
}

export const HARMONIES: HarmonyDefinition[] = [
  {
    id: 'same',
    label: ['Same hue', '同色相色系'],
    description: ['Lightness variants of this hue.', '同一色相的不同明暗变化。'],
    offsets: [0],
  },
  {
    id: 'complementary',
    label: ['Complementary', '互补色'],
    description: ['The opposite point on the hue wheel.', '色相环上相对的颜色。'],
    offsets: [0, 180],
  },
  {
    id: 'split',
    label: ['Split complementary', '分裂互补色'],
    description: ['Two hues either side of the opposite hue.', '互补色两侧的两个颜色。'],
    offsets: [0, 150, 210],
  },
  {
    id: 'triadic',
    label: ['Triadic', '三角对立色'],
    description: ['Three evenly spaced hues.', '色相环上等距的三色。'],
    offsets: [0, 120, 240],
  },
  {
    id: 'square',
    label: ['Square', '正方形配色'],
    description: ['Four hues at 90° intervals.', '色相环上每隔 90° 的四个颜色。'],
    offsets: [0, 90, 180, 270],
  },
];

const toRgb = converter('rgb');
const toHsl = converter('hsl');
const toHsv = converter('hsv');
const toLab = converter('lab65');
const toLch = converter('lch65');
const toOklch = converter('oklch');

export function normalizeHue(value: number): number {
  return ((value % 360) + 360) % 360;
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToHsl(hex: string): HslColor | null {
  const parsed = parse(hex);
  if (!parsed || parsed.mode === 'transparent') return null;
  const converted = toHsl(parsed as Color);
  if (!converted) return null;
  return {
    h: normalizeHue(converted.h ?? 0),
    s: clamp(converted.s ?? 0),
    l: clamp(converted.l ?? 0),
  };
}

export function hslToRgb(hsl: HslColor): { r: number; g: number; b: number } {
  const rgb = toRgb({
    mode: 'hsl',
    h: hsl.h,
    s: clamp(hsl.s),
    l: clamp(hsl.l),
  });
  return {
    r: clamp((rgb?.r ?? 0) * 255, 0, 255),
    g: clamp((rgb?.g ?? 0) * 255, 0, 255),
    b: clamp((rgb?.b ?? 0) * 255, 0, 255),
  };
}

export function hslToHex(hsl: HslColor): string {
  const rgb = toRgb({
    mode: 'hsl',
    h: normalizeHue(hsl.h),
    s: clamp(hsl.s),
    l: clamp(hsl.l),
  });
  return formatHex(rgb ?? { mode: 'rgb', r: 0, g: 0, b: 0 }) ?? '#000000';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const parsed = parse(hex);
  if (!parsed || parsed.mode === 'transparent') return null;
  const rgb = toRgb(parsed as Color);
  if (!rgb) return null;
  return {
    r: clamp((rgb.r ?? 0) * 255, 0, 255),
    g: clamp((rgb.g ?? 0) * 255, 0, 255),
    b: clamp((rgb.b ?? 0) * 255, 0, 255),
  };
}

export function colorFormats(hsl: HslColor): ColorFormats {
  const hex = hslToHex(hsl);
  const rgb = toRgb({ mode: 'hsl', h: hsl.h, s: hsl.s, l: hsl.l });
  const hsv = toHsv(rgb);
  const lab = toLab(rgb);
  const lch = toLch(rgb);
  const oklch = toOklch(rgb);
  const r = Math.round(clamp(rgb.r ?? 0) * 255);
  const g = Math.round(clamp(rgb.g ?? 0) * 255);
  const b = Math.round(clamp(rgb.b ?? 0) * 255);
  const black = 1 - Math.max(r, g, b) / 255;
  const c = black >= 1 ? 0 : (1 - r / 255 - black) / (1 - black);
  const m = black >= 1 ? 0 : (1 - g / 255 - black) / (1 - black);
  const y = black >= 1 ? 0 : (1 - b / 255 - black) / (1 - black);

  return {
    hex: hex.toUpperCase(),
    rgb: `rgb(${r}, ${g}, ${b})`,
    hsl: `hsl(${Math.round(normalizeHue(hsl.h))}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%)`,
    hsv: `hsv(${Math.round(normalizeHue(hsv?.h ?? 0))}, ${Math.round((hsv?.s ?? 0) * 100)}%, ${Math.round((hsv?.v ?? 0) * 100)}%)`,
    cmyk: `cmyk(${Math.round(c * 100)}%, ${Math.round(m * 100)}%, ${Math.round(y * 100)}%, ${Math.round(black * 100)}%)`,
    lab: `lab(${(lab?.l ?? 0).toFixed(1)} ${(lab?.a ?? 0).toFixed(1)} ${(lab?.b ?? 0).toFixed(1)})`,
    lch: `lch(${(lch?.l ?? 0).toFixed(1)} ${(lch?.c ?? 0).toFixed(1)} ${Math.round(normalizeHue(lch?.h ?? 0))}°)`,
    oklch: `oklch(${((oklch?.l ?? 0) * 100).toFixed(1)}% ${(oklch?.c ?? 0).toFixed(3)} ${Math.round(normalizeHue(oklch?.h ?? 0))}°)`,
  };
}

export function readableInk(hex: string): '#111111' | '#FFFFFF' {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#111111';
  const channels = [rgb.r, rgb.g, rgb.b].map((value) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.45 ? '#111111' : '#FFFFFF';
}

export function schemeSwatches(base: HslColor, harmony: HarmonyId): HslColor[] {
  if (harmony === 'same') {
    return [0.18, 0.32, 0.46, 0.6, 0.74].map((l) => ({
      h: base.h,
      s: clamp(base.s * 0.9 + 0.08),
      l,
    }));
  }
  const definition = HARMONIES.find((item) => item.id === harmony) ?? HARMONIES[0];
  return definition.offsets.map((offset) => ({
    h: normalizeHue(base.h + offset),
    s: base.s,
    l: base.l,
  }));
}

export function swatchHexes(base: HslColor, harmony: HarmonyId): string[] {
  return schemeSwatches(base, harmony).map(hslToHex);
}
