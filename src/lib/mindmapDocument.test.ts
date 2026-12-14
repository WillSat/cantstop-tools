// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APPEARANCE,
  MINDMAP_APP,
  MINDMAP_BACKUP_APP,
  MINDMAP_MAX_NODES,
  MINDMAP_THEMES,
  buildMindMapBackupPayload,
  buildMindMapExportPayload,
  cleanMindMapFileName,
  createMindMapFileRecord,
  createSampleDocument,
  defaultMindMapFileName,
  deriveAutoName,
  normalizeDocument,
  normalizeMindMapFileRecord,
  normalizeMindMapFileSummary,
  normalizeNodes,
  parseMindMapImport,
  rootPreviewsFromNodes,
  summarizeMindMapFile,
  type MindMapFileRecord,
  type MindMapNode,
} from './mindmapDocument';

function makeNode(
  id: string,
  parentId: string | null,
  text: string,
  extra: Partial<MindMapNode> = {},
): MindMapNode {
  return { id, parentId, rootId: '', text, ...extra };
}

function makeRecord(overrides: Partial<MindMapFileRecord> = {}): MindMapFileRecord {
  const root = makeNode('root', null, 'Root', { x: 10, y: 20, theme: 2 });
  const child = makeNode('child', 'root', 'Child');
  const nodes = [root, child];
  const id = overrides.id ?? 'map-1';
  const name = overrides.name ?? 'Alpha';
  const createdAt = overrides.createdAt ?? '2026-01-01T00:00:00.000Z';
  const updatedAt = overrides.updatedAt ?? '2026-01-02T00:00:00.000Z';
  return {
    id,
    name,
    createdAt,
    updatedAt,
    nodeCount: nodes.length,
    rootCount: 1,
    autoName: false,
    locked: false,
    roots: [{ id: 'root', text: 'Root', theme: 2 }],
    appearance: DEFAULT_APPEARANCE,
    nodes,
    ...overrides,
  };
}

describe('normalizeDocument', () => {
  it('normalizes roots, descendants, shared parents and bounds', () => {
    const longText = 'a'.repeat(2500);
    const document = normalizeDocument({
      app: 'cantstop-mindmap',
      version: 1,
      savedAt: '2026-03-01T10:00:00.000Z',
      name: '  My map  ',
      appearance: { background: 'sage', pattern: 'grid', font: 'mono' },
      viewport: { x: 12, y: -4, z: 9 },
      nodes: [
        makeNode('r1', null, 'Root', { x: Number.POSITIVE_INFINITY, y: -8, theme: 99 }),
        makeNode('c1', 'r1', longText),
        makeNode('g1', 'c1', 'Grandchild', { extraParentIds: ['r1', 'c1', 'g1', 'missing', ''] }),
        makeNode('c2', 'r1', 'Shared', {
          extraParentIds: ['missing'],
          highlighted: true,
          collapsed: true,
        }),
      ],
    });

    expect(document).not.toBeNull();
    expect(document!.app).toBe(MINDMAP_APP);
    expect(document!.version).toBe(1);
    expect(document!.savedAt).toBe('2026-03-01T10:00:00.000Z');
    expect(document!.name).toBe('  My map  ');
    expect(document!.appearance).toEqual({ background: 'sage', pattern: 'grid', font: 'mono' });
    expect(document!.viewport).toEqual({ x: 12, y: -4, z: 2.2 });

    const byId = new Map(document!.nodes.map((node) => [node.id, node]));
    expect(byId.get('r1')).toMatchObject({
      rootId: 'r1',
      x: 0,
      y: -8,
      theme: MINDMAP_THEMES.length - 1,
    });
    expect(byId.get('c1')!.rootId).toBe('r1');
    expect(byId.get('c1')!.text).toHaveLength(2000);
    expect(byId.get('g1')!.rootId).toBe('r1');
    expect(byId.get('g1')!.extraParentIds).toEqual(['r1']);
    expect(byId.get('c2')!.extraParentIds).toBeUndefined();
    expect(byId.get('c2')!.highlighted).toBe(true);
    expect(byId.get('c2')!.collapsed).toBe(true);
  });

  it('rejects missing, duplicate, cyclic or dangling nodes', () => {
    expect(normalizeDocument(null)).toBeNull();
    expect(normalizeDocument({})).toBeNull();
    expect(normalizeDocument({ nodes: 'nope' })).toBeNull();
    expect(
      normalizeDocument({
        nodes: [makeNode('a', null, 'A'), makeNode('a', null, 'Duplicate')],
      }),
    ).toBeNull();
    expect(
      normalizeDocument({
        nodes: [makeNode('r', null, 'R'), makeNode('c', 'r', 'C'), makeNode('g', 'missing', 'G')],
      }),
    ).toBeNull();
    expect(
      normalizeDocument({
        nodes: [makeNode('a', 'b', 'A'), makeNode('b', 'a', 'B')],
      }),
    ).toBeNull();
    expect(normalizeDocument({ nodes: [{ id: 'x', text: 'No parent id' }] })).toBeNull();
    expect(normalizeDocument({ nodes: [{ id: 'x', parentId: null }] })).toBeNull();
  });

  it('allows an empty node list but enforces the node cap', () => {
    expect(normalizeDocument({ nodes: [] })?.nodes).toEqual([]);
    const many = Array.from({ length: MINDMAP_MAX_NODES + 1 }, (_, index) =>
      makeNode(`n${index}`, null, `Node ${index}`),
    );
    expect(normalizeNodes(many)).toBeNull();
  });

  it('falls back to default appearance and viewport', () => {
    const document = normalizeDocument({
      nodes: [makeNode('r', null, 'Root')],
      appearance: { background: 'unknown', pattern: 4, font: null },
      viewport: { x: 1, y: '2', z: 1 },
    });
    expect(document!.appearance).toEqual(DEFAULT_APPEARANCE);
    expect(document!.viewport).toBeUndefined();
  });
});

describe('file records and summaries', () => {
  it('summarizes root previews with a stable cap', () => {
    const roots = Array.from({ length: 11 }, (_, index) =>
      makeNode(`r${index}`, null, `  Root ${index}  `, { theme: index }),
    );
    const previews = rootPreviewsFromNodes(roots);
    expect(previews).toHaveLength(8);
    expect(previews[0]).toEqual({ id: 'r0', text: 'Root 0', theme: 0 });
    expect(previews[7]).toEqual({ id: 'r7', text: 'Root 7', theme: 7 });
  });

  it('normalizes legacy document-shaped file payloads', () => {
    const record = normalizeMindMapFileRecord(
      {
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2026-02-02T00:00:00.000Z',
        name: 'Legacy map',
        appearance: { background: 'warm', pattern: 'diagonal', font: 'serif' },
        viewport: { x: 3, y: 4, z: 0.5 },
        locked: true,
        nodes: [makeNode('r', null, 'Root'), makeNode('c', 'r', 'Child')],
      },
      'legacy-1',
    );
    expect(record).toMatchObject({
      id: 'legacy-1',
      name: 'Legacy map',
      createdAt: '2026-02-02T00:00:00.000Z',
      updatedAt: '2026-02-02T00:00:00.000Z',
      nodeCount: 2,
      rootCount: 1,
      autoName: false,
      locked: true,
      appearance: { background: 'warm', pattern: 'diagonal', font: 'serif' },
      viewport: { x: 3, y: 4, z: 0.5 },
    });
    expect(record!.roots).toEqual([{ id: 'r', text: 'Root', theme: 0 }]);
  });

  it('derives a legacy file name from the first root and recomputes counts', () => {
    const fromRoot = normalizeMindMapFileRecord(
      { savedAt: '2026-02-02T00:00:00.000Z', nodes: [makeNode('r', null, '  Project X  ')] },
      'id-root',
    );
    expect(fromRoot!.name).toBe('Project X');
    const fallback = normalizeMindMapFileRecord(
      { savedAt: '2026-02-02T00:00:00.000Z', nodes: [makeNode('r', null, '')] },
      'id-empty',
    );
    expect(fallback!.name).toBe(defaultMindMapFileName());

    const full = normalizeMindMapFileRecord({
      ...makeRecord({ id: 'full', autoName: true, locked: true }),
      nodeCount: 99,
      rootCount: 42,
      roots: [{ id: 'bogus', text: 'Bogus', theme: 0 }],
    });
    expect(full).toMatchObject({ nodeCount: 2, rootCount: 1, autoName: true, locked: true });
    expect(full!.roots).toEqual([{ id: 'root', text: 'Root', theme: 2 }]);
  });

  it('rejects invalid file records', () => {
    expect(normalizeMindMapFileRecord(null)).toBeNull();
    expect(normalizeMindMapFileRecord({ nodes: [] })).toBeNull();
    expect(normalizeMindMapFileRecord({ id: 'x', nodes: 'bad' })).toBeNull();
    expect(
      normalizeMindMapFileRecord({ id: 'x', nodes: [makeNode('a', 'missing', 'A')] }),
    ).toBeNull();
  });

  it('normalizes legacy summaries without cached roots', () => {
    const legacy = normalizeMindMapFileSummary({
      id: 'm1',
      name: 'Map',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      nodeCount: 3,
      rootCount: 1,
    });
    expect(legacy).toEqual({
      id: 'm1',
      name: 'Map',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      nodeCount: 3,
      rootCount: 1,
      autoName: false,
      locked: false,
      roots: undefined,
    });
    expect(normalizeMindMapFileSummary({ id: 'm1', name: 'Map' })).toBeNull();
    const withRoots = normalizeMindMapFileSummary({
      ...legacy,
      roots: [{ id: 'r', text: 'Root', theme: 99 }, { id: '', text: 'bad' }, 'nope'],
    });
    expect(withRoots!.roots).toEqual([{ id: 'r', text: 'Root', theme: MINDMAP_THEMES.length - 1 }]);
  });

  it('builds new file records with a default root', () => {
    const created = createMindMapFileRecord();
    expect(created.name).toBe(defaultMindMapFileName());
    expect(created.autoName).toBe(true);
    expect(created.nodes).toHaveLength(1);
    expect(created.nodes[0]).toMatchObject({ parentId: null, x: 0, y: 0, theme: 0 });
    expect(created.rootCount).toBe(1);

    const named = createMindMapFileRecord({ name: '  Plan  ', nodes: [makeNode('r', null, 'R')] });
    expect(named.name).toBe('Plan');
    expect(named.autoName).toBe(false);
    expect(named.nodes[0].rootId).toBe('r');

    expect(() => createMindMapFileRecord({ nodes: [makeNode('a', 'missing', 'A')] })).toThrow(
      /Invalid mind map nodes/,
    );
  });

  it('cleans names and derives auto names', () => {
    expect(cleanMindMapFileName('  hello  ')).toBe('hello');
    expect(cleanMindMapFileName('   ')).toBeNull();
    expect(cleanMindMapFileName('x'.repeat(120))).toHaveLength(80);
    expect(deriveAutoName('Untitled map', 'New title')).toBe('New title');
    expect(deriveAutoName('Custom', 'New title')).toBe('Custom');
  });
});

describe('serialization and import parsing', () => {
  it('round-trips a single exported map', () => {
    const document = createSampleDocument();
    document.name = 'Sample';
    document.appearance = { background: 'cool', pattern: 'grid', font: 'mono' };
    document.viewport = { x: 1, y: 2, z: 1.2 };
    const payload = buildMindMapExportPayload(document);
    expect(payload).toMatchObject({
      app: 'cantstop-mindmap',
      version: 1,
      name: 'Sample',
      appearance: document.appearance,
      viewport: document.viewport,
    });
    expect(payload.nodes).toHaveLength(document.nodes.length);
    expect(Number.isNaN(Date.parse(payload.exportedAt))).toBe(false);

    const parsed = parseMindMapImport(payload);
    expect(parsed?.kind).toBe('document');
    if (parsed?.kind === 'document') {
      expect(parsed.document.nodes).toHaveLength(document.nodes.length);
      expect(parsed.document.name).toBe('Sample');
      expect(parsed.document.appearance).toEqual(document.appearance);
    }
  });

  it('round-trips the multi-file backup format with metadata', () => {
    const records = [
      makeRecord({
        id: 'a',
        name: 'First',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
        autoName: true,
        locked: true,
      }),
      makeRecord({
        id: 'b',
        name: 'Second',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-04T00:00:00.000Z',
      }),
    ];
    const payload = buildMindMapBackupPayload(records);
    expect(payload.app).toBe(MINDMAP_BACKUP_APP);
    expect(payload.files).toHaveLength(2);
    expect(payload.files[0]).toMatchObject({
      name: 'First',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
      autoName: true,
      locked: true,
    });

    const parsed = parseMindMapImport(JSON.parse(JSON.stringify(payload)));
    expect(parsed?.kind).toBe('backup');
    if (parsed?.kind === 'backup') {
      expect(parsed.files).toHaveLength(2);
      expect(parsed.files[0]).toMatchObject({
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
        autoName: true,
        locked: true,
      });
      expect(parsed.files[0].document.nodes).toHaveLength(2);
      expect(parsed.files[1].document.name).toBe('Second');
    }
  });

  it('rejects malformed imports', () => {
    expect(parseMindMapImport(null)).toBeNull();
    expect(parseMindMapImport('nope')).toBeNull();
    expect(parseMindMapImport({})).toBeNull();
    expect(parseMindMapImport({ app: MINDMAP_BACKUP_APP, files: [] })).toBeNull();
    expect(
      parseMindMapImport({ app: MINDMAP_BACKUP_APP, files: [{ nodes: [{ id: 'x' }] }] }),
    ).toBeNull();
    expect(
      parseMindMapImport({ nodes: [{ id: 'a', parentId: 'b', rootId: 'b', text: 'A' }] }),
    ).toBeNull();
    const tooMany = {
      app: MINDMAP_BACKUP_APP,
      files: Array.from({ length: 501 }, () => ({
        nodes: [makeNode('r', null, 'Root')],
      })),
    };
    expect(parseMindMapImport(tooMany)).toBeNull();
  });

  it('accepts plain documents regardless of the app marker', () => {
    const parsed = parseMindMapImport({
      app: 'some-old-export',
      name: 'Old',
      nodes: [makeNode('r', null, 'Root')],
    });
    expect(parsed?.kind).toBe('document');
  });

  it('summarizes records consistently with the stored shape', () => {
    const record = makeRecord({ name: 'Summary' });
    const summary = summarizeMindMapFile(record);
    expect(summary).toEqual({
      id: record.id,
      name: 'Summary',
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      nodeCount: 2,
      rootCount: 1,
      autoName: false,
      locked: false,
      roots: [{ id: 'root', text: 'Root', theme: 2 }],
    });
  });
});
