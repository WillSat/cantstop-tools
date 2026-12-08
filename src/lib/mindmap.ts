import { getLanguage } from './i18n';
import { getLatexMetrics, latexMetricsRevision } from './latexMetrics';
import { uid } from './utils';

export const MINDMAP_STORAGE_KEY = 'cantstop-mindmap-v1';
export const MINDMAP_FILES_KEY = 'cantstop-mindmap-files-v2';
export const MINDMAP_FILE_PREFIX = 'cantstop-mindmap-file-v2-';
export const MINDMAP_VERSION = 1;

export interface MindMapNode {
  id: string;
  parentId: string | null;
  rootId: string;
  text: string;
  /** Root nodes only: world-space centre. */
  x?: number;
  y?: number;
  /** Root nodes only: index into MINDMAP_THEMES. */
  theme?: number;
  /** Hides all descendants when true. */
  collapsed?: boolean;
  /** Additional parents for a shared child; the primary parentId drives layout. */
  extraParentIds?: string[];
}

export interface MindMapViewport {
  x: number;
  y: number;
  z: number;
}

export interface MindMapDocument {
  app: 'cantstop-mindmap';
  version: 1;
  savedAt: string;
  name?: string;
  appearance?: MindMapAppearance;
  viewport?: MindMapViewport;
  nodes: MindMapNode[];
}

export interface MindMapFileSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  nodeCount: number;
  rootCount: number;
  autoName: boolean;
  locked: boolean;
}

export interface MindMapFileRecord extends MindMapFileSummary {
  appearance: MindMapAppearance;
  viewport?: MindMapViewport;
  nodes: MindMapNode[];
}

export interface MindMapTheme {
  id: string;
  name: readonly [string, string];
  hue: number;
}

export type CanvasBackgroundId = 'paper' | 'warm' | 'cool' | 'white' | 'sage';
export type CanvasPatternId = 'dots' | 'horizontal' | 'diagonal' | 'grid' | 'none';
export type MindMapFontId = 'sans' | 'serif' | 'mono';

export interface MindMapAppearance {
  background: CanvasBackgroundId;
  pattern: CanvasPatternId;
  font: MindMapFontId;
}

export const CANVAS_BACKGROUNDS: Array<{
  id: CanvasBackgroundId;
  color: string;
  name: readonly [string, string];
}> = [
  { id: 'paper', color: '#e7e6e1', name: ['Paper', '纸灰'] },
  { id: 'warm', color: '#efe8da', name: ['Warm', '暖灰'] },
  { id: 'cool', color: '#e3e9ea', name: ['Cool', '冷灰'] },
  { id: 'white', color: '#f7f7f5', name: ['White', '白色'] },
  { id: 'sage', color: '#e4e9e1', name: ['Sage', '鼠尾草'] },
];

export const CANVAS_PATTERNS: Array<{
  id: CanvasPatternId;
  name: readonly [string, string];
}> = [
  { id: 'dots', name: ['Dots', '点阵'] },
  { id: 'horizontal', name: ['Horizontal', '横纹'] },
  { id: 'diagonal', name: ['Diagonal', '斜纹'] },
  { id: 'grid', name: ['Grid', '网格'] },
  { id: 'none', name: ['Plain', '纯色'] },
];

export const MINDMAP_FONTS: Array<{
  id: MindMapFontId;
  name: [string, string];
  family: string;
}> = [
  {
    id: 'sans',
    name: ['Sans', '普通'],
    family:
      '"Helvetica Neue", Helvetica, Arial, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
  },
  {
    id: 'serif',
    name: ['Serif', '衬线'],
    family:
      'Georgia, "Times New Roman", "Songti SC", "Noto Serif SC", "SimSun", serif',
  },
  {
    id: 'mono',
    name: ['Mono', '等宽'],
    family:
      '"SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", "Noto Sans Mono CJK SC", monospace',
  },
];

export const DEFAULT_APPEARANCE: MindMapAppearance = {
  background: 'paper',
  pattern: 'dots',
  font: 'sans',
};

export function normalizeAppearance(value: unknown): MindMapAppearance {
  if (!value || typeof value !== 'object') return DEFAULT_APPEARANCE;
  const raw = value as Partial<MindMapAppearance>;
  const background = CANVAS_BACKGROUNDS.some((entry) => entry.id === raw.background)
    ? (raw.background as CanvasBackgroundId)
    : DEFAULT_APPEARANCE.background;
  const pattern = CANVAS_PATTERNS.some((entry) => entry.id === raw.pattern)
    ? (raw.pattern as CanvasPatternId)
    : DEFAULT_APPEARANCE.pattern;
  const font = MINDMAP_FONTS.some((entry) => entry.id === raw.font)
    ? (raw.font as MindMapFontId)
    : DEFAULT_APPEARANCE.font;
  return { background, pattern, font };
}

export function canvasFontFamily(id: MindMapFontId): string {
  return MINDMAP_FONTS.find((entry) => entry.id === id)?.family ?? MINDMAP_FONTS[0].family;
}

const DARK_CANVAS_BACKGROUNDS: Record<CanvasBackgroundId, string> = {
  paper: '#1a1a1a',
  warm: '#1a1a1a',
  cool: '#1a1a1a',
  white: '#1a1a1a',
  sage: '#1a1a1a',
};

export function canvasBackgroundColor(id: CanvasBackgroundId, dark = false): string {
  if (dark) return DARK_CANVAS_BACKGROUNDS[id] ?? DARK_CANVAS_BACKGROUNDS.paper;
  return (
    CANVAS_BACKGROUNDS.find((entry) => entry.id === id)?.color ??
    CANVAS_BACKGROUNDS[0].color
  );
}

export const MINDMAP_THEMES: MindMapTheme[] = [
  { id: 'ocean', name: ['Ocean', '海蓝'], hue: 201 },
  { id: 'forest', name: ['Forest', '松绿'], hue: 153 },
  { id: 'ember', name: ['Ember', '暖橙'], hue: 28 },
  { id: 'rose', name: ['Rose', '玫红'], hue: 347 },
  { id: 'violet', name: ['Violet', '紫罗兰'], hue: 268 },
  { id: 'indigo', name: ['Indigo', '靛蓝'], hue: 226 },
];

// The map is authored at 2x CSS pixels so text and formulas keep their native
// resolution when the canvas sits at 100%. Keep this in sync with NodeCard.
export const MINDMAP_DESIGN_SCALE = 2;
export const ROOT_MIN_WIDTH = 136 * MINDMAP_DESIGN_SCALE;
export const ROOT_MAX_WIDTH = 300 * MINDMAP_DESIGN_SCALE;
export const ROOT_HEIGHT = 66 * MINDMAP_DESIGN_SCALE;
export const ROOT_MAX_HEIGHT = 220 * MINDMAP_DESIGN_SCALE;
export const NODE_MIN_WIDTH = 74 * MINDMAP_DESIGN_SCALE;
export const NODE_MAX_WIDTH = 224 * MINDMAP_DESIGN_SCALE;
export const NODE_HEIGHT = 46 * MINDMAP_DESIGN_SCALE;
export const NODE_MAX_HEIGHT = 600 * MINDMAP_DESIGN_SCALE;
export const H_GAP = 72 * MINDMAP_DESIGN_SCALE;
export const V_GAP = 14 * MINDMAP_DESIGN_SCALE;
export const SUBTREE_GAP = 30 * MINDMAP_DESIGN_SCALE;

export interface PositionedNode {
  node: MindMapNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  theme: number;
  multiline: boolean;
}

export interface MindMapEdge {
  key: string;
  from: PositionedNode;
  to: PositionedNode;
  path: string;
  theme: number;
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

export function estimateNodeTextWidth(text: string, depth: number): number {
  const font = depth === 0 ? 16 : 12.5;
  return text.split('\n').reduce(
    (widest, line) =>
      Math.max(
        widest,
        textUnits(line.replace(/\$[^$]*\$/g, (value) => value.slice(1, -1))) * font,
      ),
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

export function measureNodeWidth(
  node: MindMapNode,
  depth: number,
  fontFamily?: string,
): number {
  const isRoot = depth === 0;
  const lines = node.text.split('\n');
  const font = (isRoot ? 16 : 12.5) * MINDMAP_DESIGN_SCALE;
  const fontWeight = isRoot ? 600 : 500;
  const family = fontFamily ?? MINDMAP_FONTS[0].family;
  const padding = (isRoot ? 72 : 40) * MINDMAP_DESIGN_SCALE;
  const minimum = isRoot ? ROOT_MIN_WIDTH : NODE_MIN_WIDTH;
  // Allow one extra glyph above the nominal cap so a single orphan character
  // does not get pushed onto its own line at the boundary.
  const maximum = (isRoot ? ROOT_MAX_WIDTH : NODE_MAX_WIDTH) + font;
  const widest = lines.reduce(
    (max, line) =>
      Math.max(max, measureLineContentWidth(line, font, fontWeight, family)),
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
  if (!host) return measureTextBlockHeight(text, available, fontSize, fontWeight, lineHeight, fontFamily);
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

function measureNodeMetrics(
  node: MindMapNode,
  depth: number,
  fontFamily?: string,
  ignoreParagraphGap = false,
): { height: number; multiline: boolean } {
  const isRoot = depth === 0;
  const family = fontFamily ?? MINDMAP_FONTS[0].family;
  const width = measureNodeWidth(node, depth, family);
  const lines = node.text.trim() ? node.text.split('\n') : [''];
  const fontSize = (isRoot ? 16 : 12.5) * MINDMAP_DESIGN_SCALE;
  const fontWeight = isRoot ? 600 : 500;
  const lineHeight = (isRoot ? 20 : 16.25) * MINDMAP_DESIGN_SCALE;
  const normalAvailable = Math.max(
    48,
    width - (isRoot ? 64 : 68),
  );
  const normalHeights = lines.map((line) =>
    measureRichTextBlockHeight(
      line,
      normalAvailable,
      fontSize,
      fontWeight,
      lineHeight,
      family,
    ),
  );
  const multiline =
    lines.length > 1 || normalHeights.some((height) => height > lineHeight * 1.75);
  const available = Math.max(
    48,
    width - (multiline ? (isRoot ? 32 : 36) : 0),
  );
  const heights = multiline
    ? lines.map((line) =>
        measureRichTextBlockHeight(
          line,
          available,
          fontSize,
          fontWeight,
          lineHeight,
          family,
        ),
      )
    : normalHeights;
  const paragraphGap = ignoreParagraphGap
    ? 0
    : Math.max(0, lines.length - 1) * 7 * MINDMAP_DESIGN_SCALE;
  const chrome = multiline
    ? (isRoot ? 60 : 36)
    : isRoot
      ? 84
      : 52;
  const total =
    chrome +
    heights.reduce((sum, height) => sum + height, 0) +
    paragraphGap +
    (multiline ? 0 : 3 * MINDMAP_DESIGN_SCALE);
  return {
    multiline,
    height: Math.max(
      isRoot ? ROOT_HEIGHT : NODE_HEIGHT,
      Math.min(isRoot ? ROOT_MAX_HEIGHT : NODE_MAX_HEIGHT, Math.ceil(total)),
    ),
  };
}

export function layoutMindMap(
  nodes: MindMapNode[],
  fontFamily?: string,
  editingId?: string | null,
): MindMapLayout {
  const children = childMap(nodes);
  const roots = nodes.filter((node) => node.parentId === null);

  interface LocalNode {
    node: MindMapNode;
    depth: number;
    x: number;
    y: number;
    width: number;
    height: number;
    theme: number;
    multiline: boolean;
  }

  const edgeLinks: Array<{ from: string; to: string; theme: number }> = [];

  // Lay out a subtree around its own root at (0, 0). Siblings are packed
  // against the actual rectangles already placed, not against coarse subtree
  // bounding boxes. That keeps short branches close even when a neighbouring
  // branch has tall or deep descendants.
  const build = (node: MindMapNode, depth: number, theme: number): LocalNode[] => {
    const width = measureNodeWidth(node, depth, fontFamily);
    const metrics = measureNodeMetrics(node, depth, fontFamily, node.id === editingId);
    const height = metrics.height;
    const result: LocalNode[] = [
      { node, depth, x: 0, y: 0, width, height, theme, multiline: metrics.multiline },
    ];
    if (node.collapsed) return result;

    const placed: LocalNode[] = [];
    for (const child of children.get(node.id) ?? []) {
      const childWidth = measureNodeWidth(child, depth + 1, fontFamily);
      const childX = width / 2 + H_GAP + childWidth / 2;
      const childNodes = build(child, depth + 1, theme).map((entry) => ({
        ...entry,
        x: entry.x + childX,
      }));

      // Push this sibling down only as far as needed to clear the nodes of
      // already-placed siblings that overlap it horizontally.
      let shift = 0;
      for (const childNode of childNodes) {
        const childLeft = childNode.x - childNode.width / 2;
        const childRight = childNode.x + childNode.width / 2;
        for (const other of placed) {
          const otherLeft = other.x - other.width / 2;
          const otherRight = other.x + other.width / 2;
          if (childLeft >= otherRight || childRight <= otherLeft) continue;
          const required =
            other.y + other.height / 2 + V_GAP - (childNode.y - childNode.height / 2);
          if (required > shift) shift = required;
        }
      }
      for (const childNode of childNodes) {
        childNode.y += shift;
        placed.push(childNode);
      }
      edgeLinks.push({ from: node.id, to: child.id, theme });
    }

    if (placed.length > 0) {
      let top = Infinity;
      let bottom = -Infinity;
      for (const entry of placed) {
        top = Math.min(top, entry.y - entry.height / 2);
        bottom = Math.max(bottom, entry.y + entry.height / 2);
      }
      const center = (top + bottom) / 2;
      for (const entry of placed) {
        entry.y -= center;
        result.push(entry);
      }
    }
    return result;
  };

  const groups: Array<{
    rootId: string;
    positions: PositionedNode[];
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
  }> = [];

  const rootOrder = new Map(nodes.map((node, index) => [node.id, index]));
  const orderedRoots = [...roots].sort(
    (a, b) =>
      (a.y ?? 0) - (b.y ?? 0) ||
      (rootOrder.get(a.id) ?? 0) - (rootOrder.get(b.id) ?? 0),
  );

  const positioned: PositionedNode[] = [];
  for (const root of orderedRoots) {
    const theme = Math.max(0, Math.min(MINDMAP_THEMES.length - 1, root.theme ?? 0));
    const localNodes = build(root, 0, theme);
    const groupPositions: PositionedNode[] = localNodes.map((entry) => ({
      node: entry.node,
      depth: entry.depth,
      x: entry.x,
      y: entry.y,
      width: entry.width,
      height: entry.height,
      theme: entry.theme,
      multiline: entry.multiline,
    }));
    positioned.push(...groupPositions);
    const groupBounds = groupPositions.reduce(
      (box, item) => ({
        minX: Math.min(box.minX, item.x - item.width / 2),
        minY: Math.min(box.minY, item.y - item.height / 2),
        maxX: Math.max(box.maxX, item.x + item.width / 2),
        maxY: Math.max(box.maxY, item.y + item.height / 2),
      }),
      { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
    );
    groups.push({ rootId: root.id, positions: groupPositions, bounds: groupBounds });
  }

  // Root centres share one vertical axis. Stack the complete root subtrees
  // top to bottom without allowing a root to be dragged elsewhere.
  let cursorY = 0;
  for (const group of groups) {
    const shift = cursorY - group.bounds.minY;
    for (const item of group.positions) item.y += shift;
    group.bounds.minY += shift;
    group.bounds.maxY += shift;
    cursorY = group.bounds.maxY + SUBTREE_GAP;
  }

  const positionById = new Map(positioned.map((item) => [item.node.id, item]));
  const edges: MindMapEdge[] = [];
  for (const link of edgeLinks) {
    const from = positionById.get(link.from);
    const to = positionById.get(link.to);
    if (!from || !to) continue;
    const x1 = from.x + from.width / 2;
    const x2 = to.x - to.width / 2;
    const control = (x2 - x1) * 0.55;
    edges.push({
      key: `${link.from}-${link.to}`,
      from,
      to,
      theme: link.theme,
      path: `M ${x1} ${from.y} C ${x1 + control} ${from.y}, ${x2 - control} ${to.y}, ${x2} ${to.y}`,
    });
  }

  for (const node of nodes) {
    if (!node.extraParentIds?.length) continue;
    const to = positionById.get(node.id);
    if (!to) continue;
    for (const parentId of node.extraParentIds) {
      const from = positionById.get(parentId);
      if (!from) continue;
      const forward = from.x <= to.x;
      const x1 = forward ? from.x + from.width / 2 : from.x - from.width / 2;
      const x2 = forward ? to.x - to.width / 2 : to.x + to.width / 2;
      const control = (x2 - x1) * 0.55;
      edges.push({
        key: `shared-${parentId}-${node.id}`,
        from,
        to,
        theme: from.theme,
        path: `M ${x1} ${from.y} C ${x1 + control} ${from.y}, ${x2 - control} ${to.y}, ${x2} ${to.y}`,
      });
    }
  }

  const bounds = positioned.reduce(
    (box, item) => ({
      minX: Math.min(box.minX, item.x - item.width / 2),
      minY: Math.min(box.minY, item.y - item.height / 2),
      maxX: Math.max(box.maxX, item.x + item.width / 2),
      maxY: Math.max(box.maxY, item.y + item.height / 2),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );

  return {
    nodes: positioned,
    edges,
    bounds:
      positioned.length > 0
        ? bounds
        : { minX: -200, minY: -120, maxX: 200, maxY: 120 },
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

export function normalizeViewport(value: unknown): MindMapViewport | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<MindMapViewport>;
  if (
    typeof candidate.x !== 'number' ||
    !Number.isFinite(candidate.x) ||
    typeof candidate.y !== 'number' ||
    !Number.isFinite(candidate.y) ||
    typeof candidate.z !== 'number' ||
    !Number.isFinite(candidate.z)
  ) {
    return null;
  }
  return {
    x: candidate.x,
    y: candidate.y,
    z: Math.max(0.1, Math.min(2.2, candidate.z)),
  };
}

export function normalizeDocument(value: unknown): MindMapDocument | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { nodes?: unknown; version?: unknown };
  if (!Array.isArray(raw.nodes)) return null;
  const seen = new Set<string>();
  const nodes: MindMapNode[] = [];
  for (const candidate of raw.nodes) {
    if (!candidate || typeof candidate !== 'object') return null;
    const node = candidate as Partial<MindMapNode>;
    if (
      typeof node.id !== 'string' ||
      !node.id ||
      seen.has(node.id) ||
      typeof node.text !== 'string' ||
      (node.parentId !== null && typeof node.parentId !== 'string')
    ) {
      return null;
    }
    seen.add(node.id);
    nodes.push({
      id: node.id,
      parentId: node.parentId ?? null,
      rootId: typeof node.rootId === 'string' ? node.rootId : '',
      text: node.text.slice(0, 2000),
      x: typeof node.x === 'number' ? node.x : undefined,
      y: typeof node.y === 'number' ? node.y : undefined,
      theme: typeof node.theme === 'number' ? node.theme : undefined,
      collapsed: node.collapsed === true ? true : undefined,
      extraParentIds: Array.isArray(node.extraParentIds)
        ? [...new Set(node.extraParentIds.filter((id): id is string => typeof id === 'string' && Boolean(id)))]
        : undefined,
    });
  }
  if (nodes.length > 800) return null;
  const byId = new Map(nodes.map((node) => [node.id, node]));

  // Reject cycles before deriving root IDs; layout recursion assumes a DAG.
  for (const node of nodes) {
    const chain = new Set<string>();
    let current = node;
    while (current.parentId !== null) {
      if (chain.has(current.id)) return null;
      chain.add(current.id);
      const parent = byId.get(current.parentId);
      if (!parent) return null;
      current = parent;
    }
  }

  for (const node of nodes) {
    if (node.parentId === null) {
      node.rootId = node.id;
      node.x = Number.isFinite(node.x) ? node.x : 0;
      node.y = Number.isFinite(node.y) ? node.y : 0;
      node.theme = Math.max(0, Math.min(MINDMAP_THEMES.length - 1, node.theme ?? 0));
    } else {
      if (!byId.has(node.parentId) || node.parentId === node.id) return null;
      const root = rootOf(nodes, node.parentId);
      if (!root) return null;
      node.rootId = root.id;
    }
  }
  for (const node of nodes) {
    if (!node.extraParentIds) continue;
    node.extraParentIds = node.extraParentIds.filter(
      (id) => id !== node.id && id !== node.parentId && byId.has(id),
    );
    if (node.extraParentIds.length === 0) delete node.extraParentIds;
  }
  return {
    app: 'cantstop-mindmap',
    version: 1,
    savedAt: typeof (value as { savedAt?: unknown }).savedAt === 'string'
      ? (value as { savedAt: string }).savedAt
      : new Date().toISOString(),
    name: typeof (value as { name?: unknown }).name === 'string'
      ? (value as { name: string }).name.slice(0, 80)
      : undefined,
    appearance: normalizeAppearance((value as { appearance?: unknown }).appearance),
    viewport: normalizeViewport((value as { viewport?: unknown }).viewport) ?? undefined,
    nodes,
  };
}

export function loadMindMap(): MindMapDocument | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MINDMAP_STORAGE_KEY);
    if (!raw) return null;
    return normalizeDocument(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveMindMap(document: MindMapDocument): boolean {
  try {
    window.localStorage.setItem(MINDMAP_STORAGE_KEY, JSON.stringify(document));
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_FILE_NAMES = ['Untitled map', '未命名导图'];

function defaultFileName(): string {
  return getLanguage() === 'zh' ? '未命名导图' : 'Untitled map';
}

function isDefaultFileName(name: string): boolean {
  return DEFAULT_FILE_NAMES.includes(name) || name.trim().length === 0;
}

function summarizeFile(record: MindMapFileRecord): MindMapFileSummary {
  const roots = record.nodes.filter((node) => node.parentId === null).length;
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    nodeCount: record.nodes.length,
    rootCount: roots,
    autoName: record.autoName,
    locked: record.locked,
  };
}

function readFileIndex(): MindMapFileSummary[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MINDMAP_FILES_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((entry): entry is MindMapFileSummary => {
        if (!entry || typeof entry !== 'object') return false;
        const value = entry as Partial<MindMapFileSummary>;
        return (
          typeof value.id === 'string' &&
          typeof value.name === 'string' &&
          typeof value.createdAt === 'string' &&
          typeof value.updatedAt === 'string' &&
          typeof value.nodeCount === 'number' &&
          typeof value.rootCount === 'number'
        );
      })
      .map((entry) => ({ ...entry, autoName: entry.autoName === true, locked: entry.locked === true }));
  } catch {
    return null;
  }
}

function writeFileIndex(files: MindMapFileSummary[]): void {
  try {
    window.localStorage.setItem(
      MINDMAP_FILES_KEY,
      JSON.stringify([...files].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))),
    );
  } catch {
    /* Storage can be unavailable in private modes. */
  }
}

function upsertIndex(summary: MindMapFileSummary): void {
  const index = readFileIndex() ?? [];
  const next = index.filter((entry) => entry.id !== summary.id);
  next.push(summary);
  writeFileIndex(next);
}

export function loadMindMapFile(id: string): MindMapFileRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${MINDMAP_FILE_PREFIX}${id}`);
    if (!raw) return null;
    const document = normalizeDocument(JSON.parse(raw));
    if (!document) return null;
    const index = readFileIndex();
    const summary = index?.find((entry) => entry.id === id);
    return {
      id,
      name: summary?.name ?? document.name ?? defaultFileName(),
      createdAt: summary?.createdAt ?? document.savedAt,
      updatedAt: summary?.updatedAt ?? document.savedAt,
      nodeCount: document.nodes.length,
      rootCount: document.nodes.filter((node) => node.parentId === null).length,
      autoName: summary?.autoName ?? false,
      locked: summary?.locked ?? false,
      appearance: document.appearance ?? DEFAULT_APPEARANCE,
      viewport: document.viewport,
      nodes: document.nodes,
    };
  } catch {
    return null;
  }
}

export function saveMindMapFile(record: MindMapFileRecord): MindMapFileRecord | null {
  if (typeof window === 'undefined') return null;
  const updatedAt = new Date().toISOString();
  const next: MindMapFileRecord = { ...record, updatedAt };
  const summary = summarizeFile(next);
  try {
    window.localStorage.setItem(
      `${MINDMAP_FILE_PREFIX}${next.id}`,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: updatedAt,
        name: next.name,
        appearance: next.appearance,
        viewport: next.viewport,
        locked: next.locked,
        nodes: next.nodes,
      }),
    );
    upsertIndex(summary);
    return next;
  } catch {
    return null;
  }
}

export function listMindMapFiles(): MindMapFileSummary[] {
  if (typeof window === 'undefined') return [];
  const index = readFileIndex();
  if (index !== null) return [...index].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  // One-time migration from the single-map version.
  const legacy = loadMindMap();
  if (legacy) {
    const firstRoot = legacy.nodes.find((node) => node.parentId === null);
    const name = legacy.name ?? firstRoot?.text.trim() ?? defaultFileName();
    const id = uid();
    const record: MindMapFileRecord = {
      id,
      name: name || defaultFileName(),
      createdAt: legacy.savedAt,
      updatedAt: legacy.savedAt,
      nodeCount: legacy.nodes.length,
      rootCount: legacy.nodes.filter((node) => node.parentId === null).length,
      autoName: false,
      locked: false,
      appearance: legacy.appearance ?? DEFAULT_APPEARANCE,
      nodes: legacy.nodes,
    };
    const saved = saveMindMapFile(record);
    if (saved) return [summarizeFile(saved)];
  }
  writeFileIndex([]);
  return [];
}

export function createMindMapFile(
  nodes?: MindMapNode[],
  name?: string,
  appearance?: MindMapAppearance,
  viewport?: MindMapViewport,
): MindMapFileRecord {
  const id = uid();
  const now = new Date().toISOString();
  const rootId = uid();
  const root: MindMapNode = {
    id: rootId,
    parentId: null,
    rootId,
    text: '',
    x: 0,
    y: 0,
    theme: 0,
  };
  const record: MindMapFileRecord = {
    id,
    name: name?.trim().slice(0, 80) || defaultFileName(),
    createdAt: now,
    updatedAt: now,
    nodeCount: 1,
    rootCount: 1,
    autoName: !name,
    locked: false,
    appearance: normalizeAppearance(appearance),
    viewport: normalizeViewport(viewport) ?? undefined,
    nodes: nodes && nodes.length > 0 ? nodes : [root],
  };
  const saved = saveMindMapFile(record);
  return saved ?? record;
}

export function createMindMapFileFromDocument(document: MindMapDocument): MindMapFileRecord {
  const firstRoot = document.nodes.find((node) => node.parentId === null);
  const name = document.name?.trim() || firstRoot?.text.trim() || defaultFileName();
  return createMindMapFile(document.nodes, name, document.appearance, document.viewport);
}

export function deleteMindMapFile(id: string): void {
  try {
    window.localStorage.removeItem(`${MINDMAP_FILE_PREFIX}${id}`);
    const index = readFileIndex() ?? [];
    writeFileIndex(index.filter((entry) => entry.id !== id));
  } catch {
    /* Storage can be unavailable. */
  }
}

export function renameMindMapFile(id: string, name: string): MindMapFileSummary | null {
  const record = loadMindMapFile(id);
  if (!record) return null;
  const clean = name.trim().slice(0, 80);
  if (!clean) return null;
  const saved = saveMindMapFile({ ...record, name: clean, autoName: false });
  return saved ? summarizeFile(saved) : null;
}

export function setMindMapFileLocked(id: string, locked: boolean): MindMapFileSummary | null {
  const record = loadMindMapFile(id);
  if (!record) return null;
  const saved = saveMindMapFile({ ...record, locked });
  return saved ? summarizeFile(saved) : null;
}

export function deriveAutoName(name: string, nextName: string): string {
  return isDefaultFileName(name) && nextName.trim() ? nextName.trim().slice(0, 60) : name;
}

export function createSampleDocument(): MindMapDocument {
  const zh = getLanguage() === 'zh';
  const root1 = uid();
  const root2 = uid();
  const child = (parent: MindMapNode, text: string): MindMapNode => ({
    id: uid(),
    parentId: parent.id,
    rootId: parent.rootId,
    text,
  });
  const rootA: MindMapNode = {
    id: root1,
    parentId: null,
    rootId: root1,
    text: zh ? '产品构想' : 'Product idea',
    x: 0,
    y: 0,
    theme: 0,
  };
  const rootB: MindMapNode = {
    id: root2,
    parentId: null,
    rootId: root2,
    text: zh ? '下一步' : 'Next steps',
    x: 0,
    y: 300,
    theme: 2,
  };
  const a1 = child(rootA, zh ? '为谁解决什么问题？' : 'Who is it for?');
  const a2 = child(rootA, zh ? '核心价值' : 'Core value');
  const a3 = child(rootA, zh ? '关键差异' : 'Key difference');
  const a21 = child(a2, zh ? '更省时间' : 'Saves time');
  const a22 = child(a2, zh ? '更少步骤' : 'Fewer steps');
  const b1 = child(rootB, zh ? '验证最小版本' : 'Validate MVP');
  const b2 = child(rootB, zh ? '准备发布' : 'Prepare launch');
  const b3 = child(rootB, zh ? '收集反馈' : 'Collect feedback');
  return {
    app: 'cantstop-mindmap',
    version: 1,
    savedAt: new Date().toISOString(),
    nodes: [rootA, rootB, a1, a2, a3, a21, a22, b1, b2, b3],
  };
}

export function exportMindMap(doc: MindMapDocument): void {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          app: 'cantstop-mindmap',
          version: MINDMAP_VERSION,
          exportedAt: new Date().toISOString(),
          name: doc.name,
          appearance: doc.appearance,
          viewport: doc.viewport,
          nodes: doc.nodes,
        },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  );
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.download = `mind-map-${stamp}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
