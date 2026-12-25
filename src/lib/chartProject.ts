import { plotFonts, chineseFonts, fontDefaults, validFontName } from './chartFonts';
import { chartNames, dashes, palettes } from './chart';
import { axisDefaults, defaults, type Figure } from './chartFigure';
import { symbols } from './chartSymbols';

export function saveProject(figure: Figure) {
  return JSON.stringify({ format: 'cantstop-plot', version: 1, figure }, null, 2);
}

function object(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
function range(v: unknown, min: number, max: number, integer = true) {
  return typeof v === 'number' && (!integer || Number.isInteger(v)) && min <= v && v <= max;
}
function color(v: unknown) {
  return typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);
}
function note(v: unknown) {
  return (
    object(v) &&
    typeof v.text === 'string' &&
    typeof v.icon === 'string' &&
    (v.icon === '' || symbols.some((_, i) => String(i) === v.icon)) &&
    color(v.color) &&
    range(v.size, 10, 140) &&
    range(v.rotation, -180, 180) &&
    range(v.x, 0, 100, false) &&
    range(v.y, 0, 100, false)
  );
}
function style(v: unknown) {
  if (!object(v)) return false;
  return Object.entries(v).every(([key, value]) => {
    switch (key) {
      case 'color':
        return color(value);
      case 'solid':
        return typeof value === 'boolean';
      case 'dash':
        return range(value, 0, dashes.length - 1);
      case 'curve':
        return range(value, 0, 2);
      case 'marker':
        return range(value, 0, 15);
      case 'size':
        return range(value, 2, 12);
      case 'width':
        return range(value, 1, 8, false);
      case 'opacity':
        return range(value, 10, 100);
      default:
        return false;
    }
  });
}
const limits: Record<string, [number, number, boolean?]> = {
  column: [0, 7],
  palette: [0, palettes.length - 1],
  font: [0, plotFonts.length - 1],
  chineseFont: [0, chineseFonts.length - 1],
  titleFont: [-1, plotFonts.length - 1],
  axisFont: [-1, plotFonts.length - 1],
  noteFont: [-1, plotFonts.length - 1],
  fontSize: [12, 22],
  grid: [0, 3],
  frame: [0, 2],
  legend: [0, 2],
  ticks: [3, 10],
  xMode: [0, 3],
  bars: [20, 100],
  hole: [15, 80],
  bins: [2, 60],
  smoothing: [0.25, 2, false],
  error: [0, 1],
  pairedError: [0, 2],
  heatScale: [0, 3],
  fill: [5, 100],
};
export function openProject(text: string): Figure | null {
  try {
    const data: unknown = JSON.parse(text);
    if (
      !object(data) ||
      data.format !== 'cantstop-plot' ||
      data.version !== 1 ||
      !object(data.figure)
    )
      return null;
    const f: Record<string, unknown> = { ...fontDefaults, ...data.figure };
    if (typeof f.customFont !== 'string' || !validFontName(f.customFont)) return null;
    // Projects created before axis recall do not include this field.
    if (!Object.hasOwn(f, 'axesByKind')) f.axesByKind = {};
    if (
      !object(f.axesByKind) ||
      !Object.entries(f.axesByKind).every(
        ([kind, axes]) =>
          Object.hasOwn(chartNames, kind) &&
          object(axes) &&
          Object.keys(axes).length === Object.keys(axisDefaults).length &&
          Object.entries(axisDefaults).every(([k, v]) => typeof axes[k] === typeof v) &&
          range(axes.xMode, 0, 3),
      )
    )
      return null;
    if (Object.keys(f).some((k) => !Object.hasOwn(defaults, k))) return null;
    for (const [k, v] of Object.entries(defaults)) {
      const x = f[k];
      if (typeof x !== typeof v) return null;
      if (k === 'height') {
        if (![440, 520, 630, 840].includes(Number(x))) return null;
      } else if (typeof v === 'number' && !range(x, ...limits[k])) return null;
    }
    if (
      !Object.hasOwn(chartNames, String(f.type)) ||
      !Array.isArray(f.notes) ||
      !f.notes.every(note) ||
      !object(f.edits) ||
      !Object.entries(f.edits).every(([k, s]) => /^(series|slice)[0-7]$/.test(k) && style(s))
    )
      return null;
    return f as Figure;
  } catch {
    return null;
  }
}
