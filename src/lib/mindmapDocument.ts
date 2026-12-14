import { getLanguage } from './i18n';
import { uid } from './utils';

/** App identifier stored in exported/interchange mind map files. */
export const MINDMAP_APP = 'cantstop-mindmap' as const;
/** App identifier used by the multi-file backup export. */
export const MINDMAP_BACKUP_APP = 'cantstop-mindmap-backup' as const;
export const MINDMAP_VERSION = 1;
export const MINDMAP_BACKUP_VERSION = 1;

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
  /** Legacy collapse flag kept for imported files; paged layout ignores it. */
  collapsed?: boolean;
  /** Additional parents for a shared child; the primary parentId drives layout. */
  extraParentIds?: string[];
  /** Non-root nodes only: use the dedicated gold highlight palette. */
  highlighted?: boolean;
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

/** Compact root summary shown on the overview cards without loading the map. */
export interface MindMapRootPreview {
  id: string;
  text: string;
  theme: number;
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
  /** Cached first roots for overview previews. Optional for legacy records. */
  roots?: MindMapRootPreview[];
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
    family: 'Georgia, "Times New Roman", "Songti SC", "Noto Serif SC", "SimSun", serif',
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

export const MINDMAP_THEMES: MindMapTheme[] = [
  { id: 'ocean', name: ['Ocean', '海蓝'], hue: 201 },
  { id: 'forest', name: ['Forest', '松绿'], hue: 153 },
  { id: 'ember', name: ['Ember', '暖橙'], hue: 28 },
  { id: 'rose', name: ['Rose', '玫红'], hue: 347 },
  { id: 'violet', name: ['Violet', '紫罗兰'], hue: 268 },
  { id: 'indigo', name: ['Indigo', '靛蓝'], hue: 226 },
];

export const MINDMAP_ROOT_PREVIEW_LIMIT = 8;
export const MINDMAP_MAX_NODES = 800;
export const MINDMAP_MAX_NODE_TEXT = 2000;
export const MINDMAP_MAX_FILE_NAME = 80;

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
  return CANVAS_BACKGROUNDS.find((entry) => entry.id === id)?.color ?? CANVAS_BACKGROUNDS[0].color;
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
    z: Math.max(0.05, Math.min(2.2, candidate.z)),
  };
}

function normalizeIsoString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeNodeText(value: unknown): string | null {
  return typeof value === 'string' ? value.slice(0, MINDMAP_MAX_NODE_TEXT) : null;
}

/**
 * Validate and normalize a list of nodes. Returns null when the structure is
 * unsafe (unknown parents, cycles, duplicate ids, missing fields) so callers
 * never persist or render a map that would recurse forever.
 */
export function normalizeNodes(value: unknown): MindMapNode[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const rawNodes: MindMapNode[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== 'object') return null;
    const node = candidate as Partial<MindMapNode>;
    const text = normalizeNodeText(node.text);
    if (
      typeof node.id !== 'string' ||
      !node.id ||
      seen.has(node.id) ||
      text === null ||
      (node.parentId !== null && typeof node.parentId !== 'string')
    ) {
      return null;
    }
    seen.add(node.id);
    rawNodes.push({
      id: node.id,
      parentId: node.parentId ?? null,
      rootId: typeof node.rootId === 'string' ? node.rootId : '',
      text,
      x: typeof node.x === 'number' ? node.x : undefined,
      y: typeof node.y === 'number' ? node.y : undefined,
      theme: typeof node.theme === 'number' ? node.theme : undefined,
      collapsed: node.collapsed === true ? true : undefined,
      highlighted: node.highlighted === true ? true : undefined,
      extraParentIds: Array.isArray(node.extraParentIds)
        ? [
            ...new Set(
              node.extraParentIds.filter(
                (id): id is string => typeof id === 'string' && Boolean(id),
              ),
            ),
          ]
        : undefined,
    });
  }
  if (rawNodes.length > MINDMAP_MAX_NODES) return null;
  const nodes = rawNodes;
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

  const rootOfId = (id: string): MindMapNode | null => {
    let current = byId.get(id);
    const visited = new Set<string>();
    while (current && current.parentId !== null) {
      if (visited.has(current.id)) return null;
      visited.add(current.id);
      current = byId.get(current.parentId);
    }
    return current ?? null;
  };

  for (const node of nodes) {
    if (node.parentId === null) {
      node.rootId = node.id;
      node.x = Number.isFinite(node.x) ? node.x : 0;
      node.y = Number.isFinite(node.y) ? node.y : 0;
      node.theme = Math.max(0, Math.min(MINDMAP_THEMES.length - 1, node.theme ?? 0));
    } else {
      if (!byId.has(node.parentId) || node.parentId === node.id) return null;
      const root = rootOfId(node.parentId);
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
  return nodes;
}

export function normalizeDocument(value: unknown): MindMapDocument | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { nodes?: unknown; version?: unknown };
  if (!Array.isArray(raw.nodes)) return null;
  const nodes = normalizeNodes(raw.nodes);
  if (!nodes) return null;
  return {
    app: MINDMAP_APP,
    version: 1,
    savedAt:
      typeof (value as { savedAt?: unknown }).savedAt === 'string'
        ? (value as { savedAt: string }).savedAt
        : new Date().toISOString(),
    name:
      typeof (value as { name?: unknown }).name === 'string'
        ? (value as { name: string }).name.slice(0, MINDMAP_MAX_FILE_NAME)
        : undefined,
    appearance: normalizeAppearance((value as { appearance?: unknown }).appearance),
    viewport: normalizeViewport((value as { viewport?: unknown }).viewport) ?? undefined,
    nodes,
  };
}

const DEFAULT_FILE_NAMES = ['Untitled map', '未命名导图'];

export function defaultMindMapFileName(): string {
  return getLanguage() === 'zh' ? '未命名导图' : 'Untitled map';
}

export function isDefaultMindMapName(name: string): boolean {
  return DEFAULT_FILE_NAMES.includes(name) || name.trim().length === 0;
}

export function deriveAutoName(name: string, nextName: string): string {
  return isDefaultMindMapName(name) && nextName.trim() ? nextName.trim().slice(0, 60) : name;
}

export function cleanMindMapFileName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const clean = name.trim().slice(0, MINDMAP_MAX_FILE_NAME);
  return clean.length > 0 ? clean : null;
}

export function rootPreviewsFromNodes(nodes: MindMapNode[]): MindMapRootPreview[] {
  return nodes
    .filter((node) => node.parentId === null)
    .slice(0, MINDMAP_ROOT_PREVIEW_LIMIT)
    .map((node) => ({
      id: node.id,
      text: node.text.trim(),
      theme: node.theme ?? 0,
    }));
}

function normalizeRootPreviews(value: unknown): MindMapRootPreview[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const previews: MindMapRootPreview[] = [];
  for (const entry of value) {
    if (previews.length >= MINDMAP_ROOT_PREVIEW_LIMIT) break;
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Partial<MindMapRootPreview>;
    if (typeof raw.id !== 'string' || !raw.id || typeof raw.text !== 'string') continue;
    previews.push({
      id: raw.id,
      text: raw.text.slice(0, MINDMAP_MAX_NODE_TEXT),
      theme:
        typeof raw.theme === 'number' && Number.isFinite(raw.theme)
          ? Math.max(0, Math.min(MINDMAP_THEMES.length - 1, raw.theme))
          : 0,
    });
  }
  return previews;
}

/** Build the compact index entry stored alongside a map document. */
export function summarizeMindMapFile(
  record: Pick<MindMapFileRecord, 'id' | 'name' | 'createdAt' | 'updatedAt' | 'nodes'> & {
    autoName?: boolean;
    locked?: boolean;
  },
): MindMapFileSummary {
  const roots = rootPreviewsFromNodes(record.nodes);
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    nodeCount: record.nodes.length,
    rootCount: roots.length,
    autoName: record.autoName === true,
    locked: record.locked === true,
    roots,
  };
}

export function summariesEqual(a: MindMapFileSummary, b: MindMapFileSummary): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt &&
    a.nodeCount === b.nodeCount &&
    a.rootCount === b.rootCount &&
    a.autoName === b.autoName &&
    a.locked === b.locked &&
    JSON.stringify(a.roots ?? null) === JSON.stringify(b.roots ?? null)
  );
}

/** Validate a persisted index entry (including legacy entries without roots). */
export function normalizeMindMapFileSummary(value: unknown): MindMapFileSummary | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<MindMapFileSummary>;
  if (
    typeof raw.id !== 'string' ||
    !raw.id ||
    typeof raw.name !== 'string' ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string' ||
    typeof raw.nodeCount !== 'number' ||
    !Number.isFinite(raw.nodeCount) ||
    typeof raw.rootCount !== 'number' ||
    !Number.isFinite(raw.rootCount)
  ) {
    return null;
  }
  return {
    id: raw.id,
    name: raw.name,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    nodeCount: Math.max(0, Math.floor(raw.nodeCount)),
    rootCount: Math.max(0, Math.floor(raw.rootCount)),
    autoName: raw.autoName === true,
    locked: raw.locked === true,
    roots: normalizeRootPreviews(raw.roots),
  };
}

/**
 * Validate a stored file record. Both the canonical record shape and the older
 * document-per-file shape (`savedAt`, `name`, ...) are accepted so storage
 * migration and read-repair can share one normalizer.
 */
export function normalizeMindMapFileRecord(
  value: unknown,
  fallbackId?: string,
): MindMapFileRecord | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id =
    (typeof raw.id === 'string' && raw.id ? raw.id : null) ??
    (fallbackId && fallbackId.length > 0 ? fallbackId : null);
  if (!id) return null;
  const nodes = normalizeNodes(raw.nodes);
  if (!nodes) return null;
  const savedAt = normalizeIsoString(raw.savedAt);
  const updatedAt = normalizeIsoString(raw.updatedAt) ?? savedAt ?? new Date().toISOString();
  const createdAt = normalizeIsoString(raw.createdAt) ?? updatedAt;
  const documentName =
    typeof raw.name === 'string' ? raw.name.slice(0, MINDMAP_MAX_FILE_NAME) : undefined;
  const firstRoot = nodes.find((node) => node.parentId === null);
  const name =
    cleanMindMapFileName(raw.name) ??
    (documentName?.trim() ? documentName.trim() : null) ??
    firstRoot?.text.trim().slice(0, MINDMAP_MAX_FILE_NAME) ??
    defaultMindMapFileName();
  return {
    id,
    name: name || defaultMindMapFileName(),
    createdAt,
    updatedAt,
    nodeCount: nodes.length,
    rootCount: nodes.filter((node) => node.parentId === null).length,
    autoName: raw.autoName === true,
    locked: raw.locked === true,
    roots: rootPreviewsFromNodes(nodes),
    appearance: normalizeAppearance(raw.appearance),
    viewport: normalizeViewport(raw.viewport) ?? undefined,
    nodes,
  };
}

function createDefaultRootNode(): MindMapNode {
  const rootId = uid();
  return {
    id: rootId,
    parentId: null,
    rootId,
    text: '',
    x: 0,
    y: 0,
    theme: 0,
  };
}

export interface CreateMindMapFileRecordOptions {
  id?: string;
  name?: string;
  createdAt?: string;
  updatedAt?: string;
  autoName?: boolean;
  locked?: boolean;
  appearance?: MindMapAppearance;
  viewport?: MindMapViewport;
  nodes?: MindMapNode[];
}

/** Pure constructor for a map file record (no storage access). */
export function createMindMapFileRecord(
  options: CreateMindMapFileRecordOptions = {},
): MindMapFileRecord {
  const id = options.id ?? uid();
  const now = new Date().toISOString();
  const createdAt = normalizeIsoString(options.createdAt) ?? now;
  const updatedAt = normalizeIsoString(options.updatedAt) ?? createdAt;
  const rawName = options.name?.trim().slice(0, MINDMAP_MAX_FILE_NAME) ?? '';
  let nodes: MindMapNode[];
  if (options.nodes && options.nodes.length > 0) {
    const normalized = normalizeNodes(options.nodes);
    if (!normalized) throw new Error('Invalid mind map nodes.');
    nodes = normalized;
  } else {
    nodes = [createDefaultRootNode()];
  }
  return {
    id,
    name: rawName || defaultMindMapFileName(),
    createdAt,
    updatedAt,
    nodeCount: nodes.length,
    rootCount: nodes.filter((node) => node.parentId === null).length,
    autoName: options.autoName ?? !rawName,
    locked: options.locked === true,
    roots: rootPreviewsFromNodes(nodes),
    appearance: normalizeAppearance(options.appearance),
    viewport: normalizeViewport(options.viewport) ?? undefined,
    nodes,
  };
}

/** JSON payload written by the single-map and multi-file exporters. */
export interface MindMapExportPayload {
  app: 'cantstop-mindmap';
  version: 1;
  exportedAt: string;
  name?: string;
  appearance?: MindMapAppearance;
  viewport?: MindMapViewport;
  nodes: MindMapNode[];
}

export interface MindMapBackupFilePayload {
  name: string;
  createdAt: string;
  updatedAt: string;
  autoName: boolean;
  locked: boolean;
  appearance: MindMapAppearance;
  viewport?: MindMapViewport;
  nodes: MindMapNode[];
}

export interface MindMapBackupPayload {
  app: 'cantstop-mindmap-backup';
  version: 1;
  exportedAt: string;
  files: MindMapBackupFilePayload[];
}

export function buildMindMapExportPayload(doc: MindMapDocument): MindMapExportPayload {
  return {
    app: MINDMAP_APP,
    version: MINDMAP_VERSION,
    exportedAt: new Date().toISOString(),
    name: doc.name,
    appearance: doc.appearance,
    viewport: doc.viewport,
    nodes: doc.nodes,
  };
}

export function buildMindMapBackupPayload(records: MindMapFileRecord[]): MindMapBackupPayload {
  return {
    app: MINDMAP_BACKUP_APP,
    version: MINDMAP_BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    files: records.map((record) => ({
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      autoName: record.autoName,
      locked: record.locked,
      appearance: record.appearance,
      viewport: record.viewport,
      nodes: record.nodes,
    })),
  };
}

export interface MindMapImportFile {
  document: MindMapDocument;
  createdAt?: string;
  updatedAt?: string;
  autoName?: boolean;
  locked?: boolean;
}

export type MindMapImport =
  { kind: 'document'; document: MindMapDocument } | { kind: 'backup'; files: MindMapImportFile[] };

export const MINDMAP_MAX_IMPORT_FILES = 500;

/**
 * Parse an imported JSON value. Supports both single exported maps and the
 * multi-file backup format produced by the overview's backup action.
 */
export function parseMindMapImport(value: unknown): MindMapImport | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.app === MINDMAP_BACKUP_APP) {
    if (!Array.isArray(raw.files) || raw.files.length === 0) return null;
    if (raw.files.length > MINDMAP_MAX_IMPORT_FILES) return null;
    const files: MindMapImportFile[] = [];
    for (const entry of raw.files) {
      if (!entry || typeof entry !== 'object') return null;
      const document = normalizeDocument(entry);
      if (!document) return null;
      const record = entry as Record<string, unknown>;
      files.push({
        document,
        createdAt: normalizeIsoString(record.createdAt) ?? undefined,
        updatedAt: normalizeIsoString(record.updatedAt) ?? undefined,
        autoName: typeof record.autoName === 'boolean' ? record.autoName : undefined,
        locked: record.locked === true,
      });
    }
    return { kind: 'backup', files };
  }
  const document = normalizeDocument(raw);
  if (!document) return null;
  return { kind: 'document', document };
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
    app: MINDMAP_APP,
    version: 1,
    savedAt: new Date().toISOString(),
    nodes: [rootA, rootB, a1, a2, a3, a21, a22, b1, b2, b3],
  };
}
