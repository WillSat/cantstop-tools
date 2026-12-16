import { getLatexMetrics, latexMetricsRevision } from './latexMetrics';
import { MINDMAP_FONTS, type MindMapNode } from './mindmapDocument';

// Document model, palettes and storage live in dedicated modules; re-export the
// full public surface here so existing imports from `lib/mindmap` keep working.
export * from './mindmapDocument';
export * from './mindmapStorage';

// The map is authored at 2x CSS pixels so text and formulas keep their native
// resolution when the canvas sits at 100%. Keep this in sync with NodeCard.
export const MINDMAP_DESIGN_SCALE = 2;
/** Extra sub-pixel headroom so a supposedly one-line card cannot wrap. */
const NODE_TEXT_WIDTH_SAFETY = 2;
export const ROOT_MIN_WIDTH = 136 * MINDMAP_DESIGN_SCALE;
export const ROOT_MAX_WIDTH = 300 * MINDMAP_DESIGN_SCALE;
export const ROOT_HEIGHT = 54 * MINDMAP_DESIGN_SCALE;
export const ROOT_MAX_HEIGHT = 220 * MINDMAP_DESIGN_SCALE;
export const NODE_MIN_WIDTH = 74 * MINDMAP_DESIGN_SCALE;
export const NODE_MAX_WIDTH = 224 * MINDMAP_DESIGN_SCALE;
export const NODE_HEIGHT = 40 * MINDMAP_DESIGN_SCALE;
export const BRANCH_BUTTON_WIDTH = 27 * MINDMAP_DESIGN_SCALE;
export const NODE_MAX_HEIGHT = 600 * MINDMAP_DESIGN_SCALE;
export const H_GAP = 56 * MINDMAP_DESIGN_SCALE;
export const V_GAP = 12 * MINDMAP_DESIGN_SCALE;

export type MindMapPageRole = 'path' | 'tree-shared';

export interface PositionedNode {
  node: MindMapNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: number;
  /** Resolved theme hue for this node's first-level branch. */
  hue: number;
  multiline: boolean;
  /** Single line that needs the tighter multiline horizontal padding. */
  compact?: boolean;
  /** Which part of the current subpage this node belongs to. */
  pageRole?: MindMapPageRole;
  /** Shared-node tone. Branch-shared nodes keep their normal theme. */
  tone?: 'normal' | 'shared';
  /** Large-tree frontier node: its button enters a subpage instead of expanding. */
  entry?: boolean;
  /** Focus node of the current subpage. */
  pageFocus?: boolean;
}

export type MindMapEdgeTone = 'shared' | 'path';

export interface MindMapEdge {
  key: string;
  from: PositionedNode;
  to: PositionedNode;
  path: string;
  hue: number;
  dotted?: boolean;
  tone?: MindMapEdgeTone;
}

export interface MindMapLayout {
  nodes: PositionedNode[];
  edges: MindMapEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

function childMap(nodes: MindMapNode[]): Map<string, MindMapNode[]> {
  const map = new Map<string, MindMapNode[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = map.get(node.parentId) ?? [];
    list.push(node);
    map.set(node.parentId, list);
  }
  return map;
}

function textUnits(text: string): number {
  let units = 0;
  for (const character of text) {
    if (/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(character)) {
      units += 1;
    } else if (/[A-Z0-9]/.test(character)) {
      units += 0.68;
    } else if (/[il.,'|!;: ]/.test(character)) {
      units += 0.36;
    } else {
      units += 0.58;
    }
  }
  return units;
}

/**
 * Visible node paragraphs. Trailing blank lines are editing artifacts rather
 * than content, so they must not turn a one-line node into a multiline card.
 */
export function splitNodeTextLines(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let end = lines.length;
  while (end > 1 && lines[end - 1].trim() === '') end -= 1;
  return lines.slice(0, end);
}

export function estimateNodeTextWidth(text: string, depth: number): number {
  const font = depth === 0 ? 16 : 12.5;
  return splitNodeTextLines(text).reduce(
    (widest, line) =>
      Math.max(widest, textUnits(line.replace(/\$[^$]*\$/g, (value) => value.slice(1, -1))) * font),
    0,
  );
}

const lineWidthCache = new Map<string, number>();

function measureLineContentWidth(
  line: string,
  fontSize: number,
  fontWeight: number,
  fontFamily: string,
): number {
  const hasFormula = /\$[^$\n]+\$/.test(line);
  const key = `${hasFormula ? latexMetricsRevision() : 0}|${fontSize}|${fontWeight}|${fontFamily}|${line}`;
  const cached = lineWidthCache.get(key);
  if (cached !== undefined) return cached;

  let width = 0;
  if (typeof document === 'undefined') {
    for (const part of line.split(/(\$[^$\n]+\$)/g)) {
      if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
        const source = part.slice(1, -1);
        const metrics = getLatexMetrics(source, fontSize);
        width += metrics ? metrics.width + 4 : textUnits(source) * fontSize;
      } else {
        width += textUnits(part) * fontSize;
      }
    }
  } else {
    const host = ensureTextMeasureHost();
    if (!host) return textUnits(line) * fontSize;
    const probe = document.createElement('span');
    Object.assign(probe.style, {
      display: 'inline-block',
      whiteSpace: 'pre',
      lineHeight: '1',
      textRendering: 'geometricPrecision',
      fontFamily,
      fontSize: `${fontSize}px`,
      fontWeight: String(fontWeight),
    });
    for (const part of line.split(/(\$[^$\n]+\$)/g)) {
      if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
        const source = part.slice(1, -1);
        const metrics = getLatexMetrics(source, fontSize);
        if (metrics) {
          const placeholder = document.createElement('span');
          Object.assign(placeholder.style, {
            display: 'inline-block',
            width: `${metrics.width + 4}px`,
            height: '1px',
          });
          probe.appendChild(placeholder);
        } else {
          probe.appendChild(document.createTextNode(source));
        }
      } else {
        probe.appendChild(document.createTextNode(part));
      }
    }
    host.appendChild(probe);
    width = probe.getBoundingClientRect().width;
    host.removeChild(probe);
  }

  if (lineWidthCache.size > 2000) lineWidthCache.clear();
  lineWidthCache.set(key, width);
  return width;
}

export function measureNodeWidth(node: MindMapNode, depth: number, fontFamily?: string): number {
  const isRoot = depth === 0;
  const lines = splitNodeTextLines(node.text);
  const font = (isRoot ? 16 : 12.5) * MINDMAP_DESIGN_SCALE;
  const fontWeight = isRoot ? 600 : 500;
  const family = fontFamily ?? MINDMAP_FONTS[0].family;
  const padding = (isRoot ? 50 : 36) * MINDMAP_DESIGN_SCALE;
  const minimum = isRoot ? ROOT_MIN_WIDTH : NODE_MIN_WIDTH;
  // Allow one extra glyph above the nominal cap so a single orphan character
  // does not get pushed onto its own line at the boundary.
  const maximum = (isRoot ? ROOT_MAX_WIDTH : NODE_MAX_WIDTH) + font;
  const widest = lines.reduce(
    (max, line) => Math.max(max, measureLineContentWidth(line, font, fontWeight, family)),
    0,
  );
  // A couple of pixels of rounding headroom keep the last glyph from wrapping.
  const raw = widest > 0 ? widest + padding + 2 : minimum;
  return Math.max(minimum, Math.min(maximum, Math.ceil(raw)));
}

const textHeightCache = new Map<string, number>();
let textMeasureHost: HTMLDivElement | null = null;

function measureTextBlockHeight(
  text: string,
  available: number,
  fontSize: number,
  fontWeight: number,
  lineHeight: number,
  fontFamily: string,
): number {
  if (typeof document === 'undefined') {
    const ratio = textUnits(text) * fontSize;
    return Math.max(lineHeight, Math.ceil(ratio / available) * lineHeight);
  }
  const key = `${available}|${fontSize}|${fontWeight}|${lineHeight}|${fontFamily}|${text}`;
  const cached = textHeightCache.get(key);
  if (cached !== undefined) return cached;

  if (!textMeasureHost) {
    textMeasureHost = document.createElement('div');
    textMeasureHost.setAttribute('aria-hidden', 'true');
    Object.assign(textMeasureHost.style, {
      position: 'absolute',
      left: '-100000px',
      top: '0',
      width: '0',
      height: '0',
      overflow: 'hidden',
      visibility: 'hidden',
      pointerEvents: 'none',
    });
    document.body.appendChild(textMeasureHost);
  }

  const probe = document.createElement('div');
  Object.assign(probe.style, {
    width: `${available}px`,
    boxSizing: 'border-box',
    margin: '0',
    padding: '0',
    fontFamily,
    fontSize: `${fontSize}px`,
    fontWeight: String(fontWeight),
    lineHeight: `${lineHeight}px`,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    textRendering: 'geometricPrecision',
  });
  probe.textContent = text || '\u200b';
  textMeasureHost.appendChild(probe);
  const height = Math.max(lineHeight, probe.getBoundingClientRect().height);
  textMeasureHost.removeChild(probe);
  if (textHeightCache.size > 2000) textHeightCache.clear();
  textHeightCache.set(key, height);
  return height;
}

function ensureTextMeasureHost(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null;
  if (!textMeasureHost) {
    textMeasureHost = document.createElement('div');
    textMeasureHost.setAttribute('aria-hidden', 'true');
    Object.assign(textMeasureHost.style, {
      position: 'absolute',
      left: '-100000px',
      top: '0',
      width: '0',
      height: '0',
      overflow: 'hidden',
      visibility: 'hidden',
      pointerEvents: 'none',
    });
    document.body.appendChild(textMeasureHost);
  }
  return textMeasureHost;
}

function measurePlainTextLineCount(
  text: string,
  available: number,
  fontSize: number,
  fontWeight: number,
  lineHeight: number,
  fontFamily: string,
): number {
  const host = ensureTextMeasureHost();
  if (!host) return 1;
  const key = `lines|${available}|${fontSize}|${fontWeight}|${lineHeight}|${fontFamily}|${text}`;
  const cached = textHeightCache.get(key);
  if (cached !== undefined) return cached;
  const probe = document.createElement('div');
  Object.assign(probe.style, {
    width: `${available}px`,
    boxSizing: 'border-box',
    margin: '0',
    padding: '0',
    fontFamily,
    fontSize: `${fontSize}px`,
    fontWeight: String(fontWeight),
    lineHeight: `${lineHeight}px`,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    textRendering: 'geometricPrecision',
  });
  probe.textContent = text || '\u200b';
  host.appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  host.removeChild(probe);
  const lines = Math.max(1, Math.round((height + 0.5) / lineHeight));
  textHeightCache.set(key, lines);
  return lines;
}

function measureRichTextBlockHeight(
  text: string,
  available: number,
  fontSize: number,
  fontWeight: number,
  lineHeight: number,
  fontFamily: string,
): number {
  if (!text.includes('$')) {
    return measureTextBlockHeight(text, available, fontSize, fontWeight, lineHeight, fontFamily);
  }
  if (typeof document === 'undefined') {
    return measureTextBlockHeight(text, available, fontSize, fontWeight, lineHeight, fontFamily);
  }
  const host = ensureTextMeasureHost();
  if (!host)
    return measureTextBlockHeight(text, available, fontSize, fontWeight, lineHeight, fontFamily);
  const key = `rich|${latexMetricsRevision()}|${available}|${fontSize}|${fontWeight}|${lineHeight}|${fontFamily}|${text}`;
  const cached = textHeightCache.get(key);
  if (cached !== undefined) return cached;

  const probe = document.createElement('div');
  Object.assign(probe.style, {
    width: `${available}px`,
    boxSizing: 'border-box',
    margin: '0',
    padding: '0',
    fontFamily,
    fontSize: `${fontSize}px`,
    fontWeight: String(fontWeight),
    lineHeight: `${lineHeight}px`,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    textRendering: 'geometricPrecision',
  });
  const parts = text.split(/(\$[^$\n]+\$)/g);
  for (const part of parts) {
    if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
      const source = part.slice(1, -1);
      const metrics = getLatexMetrics(source, fontSize);
      if (metrics) {
        const placeholder = document.createElement('span');
        Object.assign(placeholder.style, {
          display: 'inline-block',
          width: `${metrics.width + 4}px`,
          height: `${metrics.height}px`,
          verticalAlign: 'middle',
        });
        probe.appendChild(placeholder);
      } else {
        probe.appendChild(document.createTextNode(source));
      }
    } else {
      probe.appendChild(document.createTextNode(part));
    }
  }
  host.appendChild(probe);
  const height = Math.max(lineHeight, probe.getBoundingClientRect().height);
  host.removeChild(probe);
  if (textHeightCache.size > 2000) textHeightCache.clear();
  textHeightCache.set(key, height);
  return height;
}

export function measureNodeHeight(
  node: MindMapNode,
  depth: number,
  fontFamily?: string,
  ignoreParagraphGap = false,
): number {
  return measureNodeMetrics(node, depth, fontFamily, ignoreParagraphGap).height;
}

export function measureNodeMetrics(
  node: MindMapNode,
  depth: number,
  fontFamily?: string,
  ignoreParagraphGap = false,
): { height: number; multiline: boolean; compact: boolean } {
  const isRoot = depth === 0;
  const family = fontFamily ?? MINDMAP_FONTS[0].family;
  const width = measureNodeWidth(node, depth, family);
  const lines = splitNodeTextLines(node.text);
  // The textarea while editing shows raw line breaks, including a trailing
  // empty line, so its measured height must use those raw lines.
  const editingLines = ignoreParagraphGap ? node.text.replace(/\r\n?/g, '\n').split('\n') : lines;
  const fontSize = (isRoot ? 16 : 12.5) * MINDMAP_DESIGN_SCALE;
  const fontWeight = isRoot ? 600 : 500;
  const lineHeight = (isRoot ? 20 : 16.25) * MINDMAP_DESIGN_SCALE;
  const singleAvailable = Math.max(48, width - (isRoot ? 64 : 68));
  const multilineAvailable = Math.max(48, width - (isRoot ? 32 : 36));
  // Ask the browser itself whether each paragraph wraps at the exact content
  // widths used by the card. This avoids font-metric rounding differences
  // between the hidden probe and the rendered node.
  const lineFits = (line: string, available: number): boolean => {
    if (!line.includes('$')) {
      return (
        measurePlainTextLineCount(line, available, fontSize, fontWeight, lineHeight, family) === 1
      );
    }
    return measureLineContentWidth(line, fontSize, fontWeight, family) <= available - 1;
  };
  const hasHardBreak = lines.length > 1;
  const fitsSingleLine =
    !hasHardBreak && lineFits(lines[0] ?? '', singleAvailable - NODE_TEXT_WIDTH_SAFETY);
  const fitsMultilineLine = !hasHardBreak && lineFits(lines[0] ?? '', multilineAvailable);
  // Explicit newlines and text that cannot fit one line at the wider content
  // width are multiline. Text that only needs the wider padding stays a
  // centred single-line card in compact form.
  const multiline = hasHardBreak || !fitsMultilineLine;
  const compact = !multiline && !fitsSingleLine;
  const available = multiline ? multilineAvailable : compact ? multilineAvailable : singleAvailable;
  // While editing, the textarea shows the raw source (including LaTeX `$...$`),
  // so its height must follow plain text wrapping rather than rendered formulas.
  const heights = editingLines.map((line) =>
    ignoreParagraphGap
      ? measureTextBlockHeight(line, available, fontSize, fontWeight, lineHeight, family)
      : measureRichTextBlockHeight(line, available, fontSize, fontWeight, lineHeight, family),
  );
  const paragraphGap = ignoreParagraphGap
    ? 0
    : Math.max(0, lines.length - 1) * 7 * MINDMAP_DESIGN_SCALE;
  const chrome = isRoot ? 48 : 36;
  const total =
    chrome +
    heights.reduce((sum, height) => sum + height, 0) +
    paragraphGap +
    (multiline ? 0 : 3 * MINDMAP_DESIGN_SCALE);
  return {
    multiline,
    compact,
    height: Math.max(
      isRoot ? ROOT_HEIGHT : NODE_HEIGHT,
      Math.min(isRoot ? ROOT_MAX_HEIGHT : NODE_MAX_HEIGHT, Math.ceil(total)),
    ),
  };
}

export function descendantCounts(nodes: MindMapNode[]): Map<string, number> {
  const children = childMap(nodes);
  const counts = new Map<string, number>();
  const visit = (id: string): number => {
    const cached = counts.get(id);
    if (cached !== undefined) return cached;
    let total = 0;
    for (const child of children.get(id) ?? []) total += 1 + visit(child.id);
    counts.set(id, total);
    return total;
  };
  for (const node of nodes) visit(node.id);
  return counts;
}

export function descendantsOf(nodes: MindMapNode[], id: string): Set<string> {
  const children = childMap(nodes);
  const result = new Set<string>([id]);
  const queue = [id];
  while (queue.length) {
    const current = queue.pop()!;
    for (const child of children.get(current) ?? []) {
      if (!result.has(child.id)) {
        result.add(child.id);
        queue.push(child.id);
      }
    }
  }
  return result;
}

export function rootOf(nodes: MindMapNode[], id: string): MindMapNode | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  let current = byId.get(id);
  while (current && current.parentId) current = byId.get(current.parentId);
  return current ?? null;
}
