// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMindMapFileRecord,
  type MindMapFileRecord,
  type MindMapNode,
} from './mindmapDocument';
import {
  MINDMAP_DB_NAME,
  MINDMAP_FILES_KEY,
  MINDMAP_FILES_KEY_V1,
  MINDMAP_FILE_PREFIX,
  MINDMAP_FILE_PREFIX_LEGACY,
  MINDMAP_FILE_PREFIX_V1,
  MINDMAP_PENDING_KEY,
  MINDMAP_STORAGE_KEY,
  MindMapStorageError,
  classifyStorageError,
  clearMindMapPendingJournal,
  createMindMapFile,
  createMindMapFileFromDocument,
  createMindMapStorage,
  deleteMindMapFile,
  estimateMindMapStorage,
  getMindMapStorageInfo,
  importMindMapEntries,
  initializeMindMapStorage,
  listMindMapFiles,
  loadMindMapFile,
  mergePendingJournalRecord,
  readMindMapPendingJournal,
  repairMindMapIndex,
  renameMindMapFile,
  resetMindMapStorageForTests,
  saveMindMapFile,
  setMindMapFileLocked,
  writeMindMapPendingJournal,
  type KeyValueStorage,
  type MindMapStorage,
  type MindMapStorageFaultPoint,
} from './mindmapStorage';

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

function quotaError(): Error {
  return new DOMException('The quota has been exceeded.', 'QuotaExceededError');
}

type FailWrite = (key: string, value: string, storage: MemoryStorage) => Error | null;

class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  maxBytes = Number.POSITIVE_INFINITY;
  failWrites: FailWrite | null = null;
  failRemoves: ((key: string, storage: MemoryStorage) => Error | null) | null = null;

  constructor(initial: Record<string, string> = {}) {
    for (const [key, value] of Object.entries(initial)) this.data.set(key, value);
  }

  get length(): number {
    return this.data.size;
  }

  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    const failure = this.failWrites?.(key, value, this);
    if (failure) throw failure;
    let total = key.length + value.length;
    for (const [existingKey, existingValue] of this.data) {
      if (existingKey === key) continue;
      total += existingKey.length + existingValue.length;
    }
    if (total > this.maxBytes) throw quotaError();
    this.data.set(key, value);
  }

  removeItem(key: string): void {
    const failure = this.failRemoves?.(key, this);
    if (failure) throw failure;
    this.data.delete(key);
  }

  /** Seed data without quota checks. */
  setRaw(key: string, value: string): void {
    this.data.set(key, value);
  }

  keys(): string[] {
    return [...this.data.keys()].sort();
  }

  bytes(): number {
    let total = 0;
    for (const [key, value] of this.data) total += key.length + value.length;
    return total;
  }
}

function newIdbFactory(): { idb: IDBFactory; raw: IDBFactory } {
  const factory = new IDBFactory();
  return {
    idb: factory as unknown as IDBFactory,
    raw: factory as unknown as IDBFactory,
  };
}

interface TestContext {
  idb: IDBFactory | null;
  rawFactory: IDBFactory;
  local: MemoryStorage;
  storage: MindMapStorage;
}

function createContext(
  options: {
    idb?: IDBFactory | null;
    rawFactory?: IDBFactory;
    local?: MemoryStorage;
    faultInjector?: (point: MindMapStorageFaultPoint) => Error | null | undefined;
    now?: () => string;
  } = {},
): TestContext {
  const generated = newIdbFactory();
  const idb = options.idb === undefined ? generated.idb : options.idb;
  const rawFactory = options.rawFactory ?? generated.raw;
  const local = options.local ?? new MemoryStorage();
  const storage = createMindMapStorage({
    indexedDB: idb,
    storage: local,
    faultInjector: options.faultInjector,
    now: options.now,
  });
  return { idb, rawFactory, local, storage };
}

function makeRecord(
  id: string,
  name: string,
  updatedAt: string,
  overrides: Partial<MindMapFileRecord> = {},
): MindMapFileRecord {
  const rootId = `${id}-root`;
  const nodes: MindMapNode[] = overrides.nodes ?? [
    { id: rootId, parentId: null, rootId, text: `${name} root`, x: 10, y: 20, theme: 1 },
    { id: `${id}-child`, parentId: rootId, rootId, text: 'Child' },
  ];
  return createMindMapFileRecord({
    id,
    name,
    createdAt: overrides.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt,
    autoName: overrides.autoName,
    locked: overrides.locked,
    appearance: overrides.appearance,
    viewport: overrides.viewport,
    nodes,
  });
}

interface LegacySummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  nodeCount: number;
  rootCount: number;
  autoName: boolean;
  locked: boolean;
}

function legacySummary(
  record: MindMapFileRecord,
  overrides: Partial<LegacySummary> = {},
): LegacySummary {
  return {
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    nodeCount: record.nodes.length,
    rootCount: record.nodes.filter((node) => node.parentId === null).length,
    autoName: record.autoName,
    locked: record.locked,
    ...overrides,
  };
}

/** Old localStorage payload shape for a file (document-per-file). */
function legacyFileDocument(record: MindMapFileRecord): Record<string, unknown> {
  return {
    app: 'cantstop-mindmap',
    version: 1,
    savedAt: record.updatedAt,
    name: record.name,
    appearance: record.appearance,
    viewport: record.viewport,
    locked: record.locked,
    nodes: record.nodes,
  };
}

function seedLegacyV2(
  local: MemoryStorage,
  docs: Array<{
    record: MindMapFileRecord;
    index?: LegacySummary | null;
    docName?: string;
    savedAt?: string;
  }>,
): void {
  const index: LegacySummary[] = [];
  for (const entry of docs) {
    if (entry.index !== null) {
      index.push(entry.index ?? legacySummary(entry.record));
    }
    const payload = legacyFileDocument(entry.record);
    if (entry.docName !== undefined) payload.name = entry.docName;
    if (entry.savedAt !== undefined) payload.savedAt = entry.savedAt;
    local.setRaw(`${MINDMAP_FILE_PREFIX}${entry.record.id}`, JSON.stringify(payload));
  }
  local.setRaw(MINDMAP_FILES_KEY, JSON.stringify(index));
}

async function openRawDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(MINDMAP_DB_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function rawGetAll(factory: IDBFactory, storeName: string): Promise<unknown[]> {
  const db = await openRawDb(factory);
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result as unknown[]);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

async function rawPut(factory: IDBFactory, storeName: string, value: unknown): Promise<void> {
  const db = await openRawDb(factory);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

async function rawDelete(factory: IDBFactory, storeName: string, key: string): Promise<void> {
  const db = await openRawDb(factory);
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// ---------------------------------------------------------------------------
// IndexedDB backend
// ---------------------------------------------------------------------------

describe('IndexedDB primary storage', () => {
  it('creates the database, stores maps atomically with summaries and persists across sessions', async () => {
    const ctx = createContext();
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.fallbackReason).toBeNull();
    expect(init.migrated).toBeNull();
    expect(init.warning).toBeNull();
    expect(init.repaired).toMatchObject({ persisted: true, corrupt: [] });

    const before = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    const after = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    await ctx.storage.putFile(before);
    await ctx.storage.putFile(after);

    const list = await ctx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['map-b', 'map-a']);
    expect(list[0].roots).toEqual([{ id: 'map-b-root', text: 'Beta root', theme: 1 }]);
    expect(list[0].nodeCount).toBe(2);
    expect(list[0].rootCount).toBe(1);

    const loaded = await ctx.storage.getFile('map-a');
    expect(loaded).not.toBeNull();
    expect(loaded!.nodes).toHaveLength(2);
    expect(loaded!.name).toBe('Alpha');
    expect(await ctx.storage.getFile('missing')).toBeNull();

    // A second storage instance on the same database sees the same data and
    // does not re-run legacy migration.
    ctx.storage.close();
    const second = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    const secondInit = await second.initialize();
    expect(secondInit.backend).toBe('indexeddb');
    expect(secondInit.migrated).toBeNull();
    expect((await second.listFiles()).map((entry) => entry.id)).toEqual(['map-b', 'map-a']);

    await second.deleteFile('map-a');
    expect((await second.listFiles()).map((entry) => entry.id)).toEqual(['map-b']);
    expect(await second.getFile('map-a')).toBeNull();
    second.close();

    const third = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    await third.initialize();
    expect((await third.listFiles()).map((entry) => entry.id)).toEqual(['map-b']);
    third.close();
  });

  it('shares one initialization across concurrent callers', async () => {
    const local = new MemoryStorage();
    const record = makeRecord('only', 'Only', '2026-01-02T00:00:00.000Z');
    seedLegacyV2(local, [{ record }]);
    const ctx = createContext({ local });
    const [first, second] = await Promise.all([ctx.storage.initialize(), ctx.storage.initialize()]);
    expect(first).toBe(second);
    expect(first.migrated?.fileCount).toBe(1);
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['only']);
  });

  it('migrates legacy v2 maps, repairing partial writes and stale index metadata', async () => {
    const local = new MemoryStorage();
    const mapA = makeRecord('map-a', 'Index Old Name', '2026-01-02T00:00:00.000Z', {
      autoName: true,
      locked: true,
    });
    // Doc A is newer than the index and was renamed/locked before the index update failed.
    seedLegacyV2(local, [
      {
        record: mapA,
        index: legacySummary(mapA, {
          name: 'Index Old Name',
          updatedAt: '2026-01-02T00:00:00.000Z',
          nodeCount: 1,
          autoName: true,
        }),
        docName: 'Doc New Name',
        savedAt: '2026-01-05T00:00:00.000Z',
      },
    ]);
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-b`, JSON.stringify(legacyFileDocument(mapB)));
    const mapC = makeRecord('map-c', 'Orphan C', '2026-01-06T00:00:00.000Z');
    // Orphan document: file content was saved but the old index update failed.
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-c`, JSON.stringify(legacyFileDocument(mapC)));
    local.setRaw(
      MINDMAP_FILES_KEY,
      JSON.stringify([
        legacySummary(mapA, {
          name: 'Index Old Name',
          updatedAt: '2026-01-02T00:00:00.000Z',
          nodeCount: 1,
          autoName: true,
        }),
        legacySummary(mapB),
      ]),
    );
    // Unreadable legacy entry: must be left untouched, never deleted.
    local.setRaw(`${MINDMAP_FILE_PREFIX}corrupt`, '{definitely not json');
    // Old single-map key alongside file data: already represented by files.
    const singleMap = {
      app: 'cantstop-mindmap',
      version: 1,
      savedAt: '2025-11-01T00:00:00.000Z',
      name: 'Ancient single map',
      nodes: [
        { id: 'old-root', parentId: null, rootId: 'old-root', text: 'Old', x: 0, y: 0, theme: 0 },
      ],
    };
    local.setRaw(MINDMAP_STORAGE_KEY, JSON.stringify(singleMap));

    const ctx = createContext({ local });
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.migrated).toEqual({
      from: 'localstorage',
      fileCount: 3,
      skippedLegacyKeys: 1,
      ignoredSingleMap: true,
    });
    expect(init.warning).toBeNull();

    const list = await ctx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['map-c', 'map-a', 'map-b']);
    const migratedA = list.find((entry) => entry.id === 'map-a')!;
    expect(migratedA).toMatchObject({
      name: 'Doc New Name',
      updatedAt: '2026-01-05T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      autoName: true,
      locked: true,
      nodeCount: 2,
    });
    // rootCount is derived from nodes, not trusted from the stale index.
    expect(migratedA.rootCount).toBe(1);

    // Migrated keys are cleaned up, unreadable and ignored keys are preserved.
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-a`)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-c`)).toBeNull();
    expect(local.getItem(MINDMAP_FILES_KEY)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}corrupt`)).toBe('{definitely not json');
    expect(local.getItem(MINDMAP_STORAGE_KEY)).not.toBeNull();

    // A fresh session does not re-import legacy keys or resurrect deleted maps.
    ctx.storage.close();
    const second = createMindMapStorage({ indexedDB: ctx.idb, storage: local });
    const secondInit = await second.initialize();
    expect(secondInit.migrated).toBeNull();
    expect(secondInit.repaired).toMatchObject({
      summariesAdded: 0,
      summariesUpdated: 0,
      summariesRemoved: 0,
    });
    await second.deleteFile('map-c');
    second.close();
    const third = createMindMapStorage({ indexedDB: ctx.idb, storage: local });
    await third.initialize();
    expect((await third.listFiles()).map((entry) => entry.id)).toEqual(['map-a', 'map-b']);
    expect(local.getItem(MINDMAP_STORAGE_KEY)).not.toBeNull();
    third.close();
  });

  it('migrates the legacy single-map key into a file', async () => {
    const local = new MemoryStorage();
    local.setRaw(
      MINDMAP_STORAGE_KEY,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2025-12-01T08:00:00.000Z',
        name: 'Legacy single',
        appearance: { background: 'warm', pattern: 'diagonal', font: 'serif' },
        viewport: { x: 5, y: 6, z: 1.1 },
        nodes: [
          { id: 'r1', parentId: null, rootId: 'r1', text: 'First root', x: 0, y: 0, theme: 0 },
          { id: 'r2', parentId: null, rootId: 'r2', text: 'Second root', x: 0, y: 200, theme: 3 },
          { id: 'c1', parentId: 'r1', rootId: 'r1', text: 'Child' },
        ],
      }),
    );
    const ctx = createContext({ local });
    const init = await ctx.storage.initialize();
    expect(init.migrated).toEqual({
      from: 'localstorage',
      fileCount: 1,
      skippedLegacyKeys: 0,
      ignoredSingleMap: false,
    });
    const list = await ctx.storage.listFiles();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      name: 'Legacy single',
      createdAt: '2025-12-01T08:00:00.000Z',
      updatedAt: '2025-12-01T08:00:00.000Z',
      nodeCount: 3,
      rootCount: 2,
      autoName: false,
      locked: false,
    });
    expect(list[0].roots).toHaveLength(2);
    expect(local.getItem(MINDMAP_STORAGE_KEY)).toBeNull();
    const record = await ctx.storage.getFile(list[0].id);
    expect(record!.appearance).toEqual({ background: 'warm', pattern: 'diagonal', font: 'serif' });
    expect(record!.viewport).toEqual({ x: 5, y: 6, z: 1.1 });
  });

  it('derives a name from the first root when migrating an unnamed single map', async () => {
    const local = new MemoryStorage();
    local.setRaw(
      MINDMAP_STORAGE_KEY,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2025-12-01T08:00:00.000Z',
        nodes: [{ id: 'r1', parentId: null, rootId: 'r1', text: 'Roadmap', x: 0, y: 0, theme: 0 }],
      }),
    );
    const ctx = createContext({ local });
    await ctx.storage.initialize();
    const list = await ctx.storage.listFiles();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Roadmap');
  });

  it('migrates v1 and unversioned legacy file keys', async () => {
    const local = new MemoryStorage();
    const v1a = makeRecord('v1-a', 'V1 A', '2026-01-02T00:00:00.000Z', {
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const v1b = makeRecord('v1-b', 'V1 B', '2026-01-03T00:00:00.000Z', {
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const generic = makeRecord('generic-1', 'Generic', '2026-01-04T00:00:00.000Z', {
      createdAt: '2026-01-04T00:00:00.000Z',
    });
    // v1-a's document has no name; the legacy index supplies it.
    const v1aDoc = legacyFileDocument(v1a);
    delete v1aDoc.name;
    local.setRaw(`${MINDMAP_FILE_PREFIX_V1}v1-a`, JSON.stringify(v1aDoc));
    local.setRaw(`${MINDMAP_FILE_PREFIX_V1}v1-b`, JSON.stringify(legacyFileDocument(v1b)));
    local.setRaw(
      `${MINDMAP_FILE_PREFIX_LEGACY}generic-1`,
      JSON.stringify(legacyFileDocument(generic)),
    );
    local.setRaw(
      MINDMAP_FILES_KEY_V1,
      JSON.stringify([
        legacySummary(v1a, { name: 'V1 A from index', autoName: true }),
        legacySummary(v1b, { name: 'V1 B from index', locked: true }),
      ]),
    );
    const ctx = createContext({ local });
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.migrated).toMatchObject({
      from: 'localstorage',
      fileCount: 3,
      skippedLegacyKeys: 0,
    });
    const list = await ctx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['generic-1', 'v1-b', 'v1-a']);
    expect(list.find((entry) => entry.id === 'v1-a')).toMatchObject({
      name: 'V1 A from index',
      autoName: true,
      locked: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(list.find((entry) => entry.id === 'v1-b')).toMatchObject({
      name: 'V1 B',
      autoName: false,
      locked: false,
    });
    expect(list.find((entry) => entry.id === 'generic-1')!.name).toBe('Generic');
    expect(local.getItem(`${MINDMAP_FILE_PREFIX_V1}v1-a`)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX_V1}v1-b`)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX_LEGACY}generic-1`)).toBeNull();
    expect(local.getItem(MINDMAP_FILES_KEY_V1)).toBeNull();
  });

  it('falls back to localStorage when legacy migration into IndexedDB fails', async () => {
    const local = new MemoryStorage();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    seedLegacyV2(local, [{ record: mapA }, { record: mapB }]);

    const failing = createContext({
      local,
      faultInjector: (point) => (point === 'idb-migrate' ? quotaError() : null),
    });
    const init = await failing.storage.initialize();
    expect(init.backend).toBe('localstorage');
    expect(init.fallbackReason).toBe('migration-failed');
    expect((await failing.storage.listFiles()).map((entry) => entry.id)).toEqual([
      'map-b',
      'map-a',
    ]);
    // Legacy keys are intact because the IndexedDB transaction was aborted.
    expect(local.getItem(MINDMAP_FILES_KEY)).not.toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-a`)).not.toBeNull();

    // Writes in fallback mode still work and are migrated on the next healthy load.
    const mapC = makeRecord('map-c', 'Gamma', '2026-01-04T00:00:00.000Z');
    await failing.storage.putFile(mapC);
    expect((await failing.storage.listFiles()).map((entry) => entry.id)).toEqual([
      'map-c',
      'map-b',
      'map-a',
    ]);
    failing.storage.close();

    const healthy = createMindMapStorage({ indexedDB: failing.idb, storage: local });
    const recovered = await healthy.initialize();
    expect(recovered.backend).toBe('indexeddb');
    expect(recovered.migrated?.fileCount).toBe(3);
    expect((await healthy.listFiles()).map((entry) => entry.id)).toEqual([
      'map-c',
      'map-b',
      'map-a',
    ]);
    expect(local.getItem(MINDMAP_FILES_KEY)).toBeNull();
    healthy.close();
  });

  it('rolls back an IndexedDB write that fails between document and index', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(mapA);
    ctx.storage.close();

    let armFault = true;
    const faulty = createMindMapStorage({
      indexedDB: ctx.idb,
      storage: ctx.local,
      faultInjector: (point) =>
        point === 'idb-after-file-before-summary' && armFault ? quotaError() : null,
    });
    await faulty.initialize();
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    await expect(faulty.putFile(mapB)).rejects.toMatchObject({ code: 'quota' });
    armFault = false;
    expect((await faulty.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    expect(await faulty.getFile('map-b')).toBeNull();
    const rawFiles = (await rawGetAll(ctx.rawFactory, 'files')) as Array<{ id: string }>;
    expect(rawFiles.map((entry) => entry.id)).toEqual(['map-a']);
    const rawSummaries = (await rawGetAll(ctx.rawFactory, 'summaries')) as Array<{ id: string }>;
    expect(rawSummaries.map((entry) => entry.id)).toEqual(['map-a']);

    // Overwriting an existing document must also keep the previous version intact.
    armFault = true;
    const modified = makeRecord('map-a', 'Alpha modified', '2026-01-05T00:00:00.000Z');
    await expect(faulty.putFile(modified)).rejects.toMatchObject({ code: 'quota' });
    armFault = false;
    const stillOld = await faulty.getFile('map-a');
    expect(stillOld!.name).toBe('Alpha');
    expect(stillOld!.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect((await faulty.listFiles()).map((entry) => entry.name)).toEqual(['Alpha']);

    // A failure before the transaction starts also leaves state untouched.
    const failing = createMindMapStorage({
      indexedDB: ctx.idb,
      storage: ctx.local,
      faultInjector: (point) => (point === 'idb-put-file' ? quotaError() : null),
    });
    await failing.initialize();
    await expect(failing.putFile(mapB)).rejects.toMatchObject({ code: 'quota' });
    expect((await failing.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    failing.close();

    // Once storage recovers, the queued write succeeds.
    await faulty.putFile(mapB);
    expect((await faulty.listFiles()).map((entry) => entry.id)).toEqual(['map-b', 'map-a']);
    faulty.close();
  });

  it('writes imported batches atomically', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(mapA);
    ctx.storage.close();

    let armFault = true;
    const faulty = createMindMapStorage({
      indexedDB: ctx.idb,
      storage: ctx.local,
      faultInjector: (point) =>
        point === 'idb-batch-after-first' && armFault ? quotaError() : null,
    });
    await faulty.initialize();
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    const mapC = makeRecord('map-c', 'Gamma', '2026-01-04T00:00:00.000Z');
    await expect(faulty.putFiles([mapB, mapC])).rejects.toMatchObject({ code: 'quota' });
    armFault = false;
    expect((await faulty.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    const rawFiles = (await rawGetAll(ctx.rawFactory, 'files')) as Array<{ id: string }>;
    expect(rawFiles.map((entry) => entry.id)).toEqual(['map-a']);

    await faulty.putFiles([mapB, mapC]);
    expect((await faulty.listFiles()).map((entry) => entry.id)).toEqual([
      'map-c',
      'map-b',
      'map-a',
    ]);
    faulty.close();
  });

  it('repairs missing, stale and orphan index entries without losing documents', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const map1 = makeRecord('map-1', 'Map One', '2026-01-02T00:00:00.000Z');
    const map2 = makeRecord('map-2', 'Map Two', '2026-01-03T00:00:00.000Z');
    const map3 = makeRecord('map-3', 'Map Three', '2026-01-04T00:00:00.000Z');
    await ctx.storage.putFiles([map1, map2, map3]);
    ctx.storage.close();

    // Corrupt the index and documents directly in IndexedDB.
    await rawDelete(ctx.rawFactory, 'summaries', 'map-1');
    await rawPut(ctx.rawFactory, 'summaries', {
      ...legacySummary(map2, { name: 'Stale name', nodeCount: 99 }),
      roots: [{ id: 'stale', text: 'Stale', theme: 0 }],
    });
    await rawPut(
      ctx.rawFactory,
      'summaries',
      legacySummary(makeRecord('ghost', 'Ghost', '2026-01-01T00:00:00.000Z')),
    );
    await rawPut(ctx.rawFactory, 'files', {
      id: 'map-3',
      name: 'Broken map',
      createdAt: '2026-01-04T00:00:00.000Z',
      updatedAt: '2026-01-04T00:00:00.000Z',
      nodes: [{ id: 'dangling', parentId: 'missing', rootId: '', text: 'Dangling' }],
    });
    const map4 = makeRecord('map-4', 'Orphan Doc', '2026-01-06T00:00:00.000Z');
    await rawPut(ctx.rawFactory, 'files', map4);

    const repairCtx = createContext({ idb: ctx.idb, rawFactory: ctx.rawFactory, local: ctx.local });
    const init = await repairCtx.storage.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.warning).toBeNull();
    expect(init.repaired).toMatchObject({
      summariesAdded: 2,
      summariesUpdated: 1,
      summariesRemoved: 2,
      corrupt: ['map-3'],
      persisted: true,
    });

    const list = await repairCtx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['map-4', 'map-2', 'map-1']);
    expect(list.find((entry) => entry.id === 'map-2')).toMatchObject({
      name: 'Map Two',
      nodeCount: 2,
      roots: [{ id: 'map-2-root', text: 'Map Two root', theme: 1 }],
    });
    expect((await repairCtx.storage.getFile('map-1'))!.nodes).toHaveLength(2);
    expect((await repairCtx.storage.getFile('map-4'))!.name).toBe('Orphan Doc');
    // The unreadable document is quarantined, not deleted.
    const rawFiles = (await rawGetAll(ctx.rawFactory, 'files')) as Array<{ id: string }>;
    expect(rawFiles.map((entry) => entry.id).sort()).toEqual(['map-1', 'map-2', 'map-3', 'map-4']);
    await expect(repairCtx.storage.getFile('map-3')).rejects.toMatchObject({ code: 'corrupt' });

    // Repair is idempotent apart from continuing to report the corrupt record.
    const again = await repairCtx.storage.repair();
    expect(again).toMatchObject({
      summariesAdded: 0,
      summariesUpdated: 0,
      summariesRemoved: 0,
      corrupt: ['map-3'],
      persisted: true,
    });
    repairCtx.storage.close();
  });

  it('keeps maps readable and reports a warning when index repair cannot persist', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const map1 = makeRecord('map-1', 'Map One', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(map1);
    ctx.storage.close();

    const faulty = createMindMapStorage({
      indexedDB: ctx.idb,
      storage: ctx.local,
      faultInjector: (point) => (point === 'idb-repair' ? quotaError() : null),
    });
    const init = await faulty.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.warning).toMatchObject({ code: 'quota' });
    expect(init.repaired).toMatchObject({ persisted: false });
    // Even though the index could not be written, documents are still derived.
    expect((await faulty.listFiles()).map((entry) => entry.id)).toEqual(['map-1']);
    expect((await faulty.getFile('map-1'))!.name).toBe('Map One');
    faulty.close();

    const healthy = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    const recovered = await healthy.initialize();
    expect(recovered.warning).toBeNull();
    expect(recovered.repaired?.persisted).toBe(true);
    expect((await healthy.listFiles()).map((entry) => entry.id)).toEqual(['map-1']);
    healthy.close();
  });
});

// ---------------------------------------------------------------------------
// Pending unload journal
// ---------------------------------------------------------------------------

describe('pending unload journal', () => {
  it('recovers a newer snapshot written just before unload', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const map = makeRecord('map-1', 'Journal map', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(map);
    ctx.storage.close();

    const newer = makeRecord('map-1', 'Journal map', '2026-01-02T00:00:05.000Z', {
      nodes: [
        {
          id: 'map-1-root',
          parentId: null,
          rootId: 'map-1-root',
          text: 'Journal map root',
          x: 0,
          y: 0,
          theme: 0,
        },
        { id: 'map-1-child', parentId: 'map-1-root', rootId: 'map-1-root', text: 'Child' },
        {
          id: 'map-1-extra',
          parentId: 'map-1-root',
          rootId: 'map-1-root',
          text: 'Typed before unload',
        },
      ],
    });
    const next = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    expect(next.writePendingJournal(newer, 'token-1')).toBe(true);
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).not.toBeNull();

    const init = await next.initialize();
    expect(init.recoveredJournal).toBe(true);
    expect(init.warning).toBeNull();
    const recovered = await next.getFile('map-1');
    expect(recovered!.nodes.map((node) => node.id)).toEqual([
      'map-1-root',
      'map-1-child',
      'map-1-extra',
    ]);
    expect(recovered!.updatedAt).toBe('2026-01-02T00:00:05.000Z');
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).toBeNull();
    next.close();
  });

  it('ignores a stale journal, restores journals for missing files and drops malformed journals', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const map = makeRecord('map-1', 'Current', '2026-01-05T00:00:00.000Z');
    await ctx.storage.putFile(map);
    ctx.storage.close();

    // Older journal must not overwrite newer stored data.
    const stale = makeRecord('map-1', 'Old', '2026-01-02T00:00:00.000Z');
    const checkStale = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    checkStale.writePendingJournal(stale, 'stale-token');
    const staleInit = await checkStale.initialize();
    expect(staleInit.recoveredJournal).toBe(false);
    expect((await checkStale.getFile('map-1'))!.name).toBe('Current');
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).toBeNull();
    checkStale.close();

    // A journal for a document that is missing from primary storage is restored.
    const ghost = makeRecord('ghost', 'Recovered ghost', '2026-01-06T00:00:00.000Z');
    const checkGhost = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    checkGhost.writePendingJournal(ghost, 'ghost-token');
    const ghostInit = await checkGhost.initialize();
    expect(ghostInit.recoveredJournal).toBe(true);
    expect((await checkGhost.listFiles()).map((entry) => entry.id)).toEqual(['ghost', 'map-1']);
    expect((await checkGhost.getFile('ghost'))!.name).toBe('Recovered ghost');
    checkGhost.close();

    // Malformed journal is discarded safely.
    ctx.local.setRaw(MINDMAP_PENDING_KEY, '{broken');
    const checkBroken = createMindMapStorage({ indexedDB: ctx.idb, storage: ctx.local });
    const brokenInit = await checkBroken.initialize();
    expect(brokenInit.recoveredJournal).toBe(false);
    expect(brokenInit.warning).toBeNull();
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).toBeNull();
    checkBroken.close();
  });

  it('exposes pending journal snapshots and merges them into backup records', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const base = makeRecord('map-1', 'Committed', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(base);
    expect(ctx.storage.readPendingJournal()).toBeNull();

    const newer = makeRecord('map-1', 'Pending newer', '2026-01-03T00:00:00.000Z');
    ctx.storage.writePendingJournal(newer, 'tok-read');
    const pending = ctx.storage.readPendingJournal();
    expect(pending?.token).toBe('tok-read');
    expect(pending?.record.name).toBe('Pending newer');
    expect(mergePendingJournalRecord([base], pending)).toEqual([newer]);
    // Older or equal journal snapshots never overwrite newer committed data.
    const older = makeRecord('map-1', 'Pending older', '2026-01-01T00:00:00.000Z');
    expect(mergePendingJournalRecord([base], { record: older })).toEqual([base]);
    // A journal for an unknown map is added so it cannot be missed in backups.
    const extra = makeRecord('map-2', 'Pending extra', '2026-01-04T00:00:00.000Z');
    expect(mergePendingJournalRecord([base], { record: extra }).map((r) => r.id)).toEqual([
      'map-1',
      'map-2',
    ]);
    expect(mergePendingJournalRecord([base], null)).toEqual([base]);
    ctx.storage.clearPendingJournal();
    expect(ctx.storage.readPendingJournal()).toBeNull();
    ctx.storage.close();
  });

  it('clears the journal for a deleted map and keeps it when storage rejects recovery', async () => {
    const ctx = createContext();
    await ctx.storage.initialize();
    const map = makeRecord('map-1', 'Delete me', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(map);
    ctx.storage.writePendingJournal(map, 'tok');
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).not.toBeNull();
    await ctx.storage.deleteFile('map-1');
    expect(ctx.local.getItem(MINDMAP_PENDING_KEY)).toBeNull();
    ctx.storage.close();

    // If recovery cannot write, the journal is retained for a later try and a
    // warning is surfaced instead of dropping the pending edits.
    const local2 = new MemoryStorage();
    const generated = newIdbFactory();
    const map2 = makeRecord('map-2', 'Keep journal', '2026-01-02T00:00:00.000Z');
    const seeding = createMindMapStorage({ indexedDB: generated.idb, storage: local2 });
    await seeding.initialize();
    await seeding.putFile(map2);
    seeding.close();
    const writer = createMindMapStorage({ indexedDB: generated.idb, storage: local2 });
    const newer = makeRecord('map-2', 'Keep journal', '2026-01-03T00:00:00.000Z');
    writer.writePendingJournal(newer, 'tok-2');
    writer.close();
    const failing = createMindMapStorage({
      indexedDB: generated.idb,
      storage: local2,
      faultInjector: (point) => (point === 'idb-put-file' ? quotaError() : null),
    });
    const init = await failing.initialize();
    expect(init.backend).toBe('indexeddb');
    expect(init.recoveredJournal).toBe(false);
    expect(init.warning).toMatchObject({ code: 'quota' });
    expect(local2.getItem(MINDMAP_PENDING_KEY)).not.toBeNull();
    expect((await failing.getFile('map-2'))!.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    failing.close();

    const healthy = createMindMapStorage({ indexedDB: generated.idb, storage: local2 });
    const recoveredInit = await healthy.initialize();
    expect(recoveredInit.recoveredJournal).toBe(true);
    expect(recoveredInit.warning).toBeNull();
    expect((await healthy.getFile('map-2'))!.updatedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(local2.getItem(MINDMAP_PENDING_KEY)).toBeNull();
    healthy.close();
  });
});

// ---------------------------------------------------------------------------
// localStorage fallback backend
// ---------------------------------------------------------------------------

describe('localStorage fallback backend', () => {
  it('reads and writes existing v2 localStorage data in place when IndexedDB is unavailable', async () => {
    const local = new MemoryStorage();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    local.setRaw(MINDMAP_FILES_KEY, JSON.stringify([legacySummary(mapA), legacySummary(mapB)]));
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-a`, JSON.stringify(legacyFileDocument(mapA)));
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-b`, JSON.stringify(legacyFileDocument(mapB)));
    // Stale single map key alongside v2 data must stay untouched.
    local.setRaw(
      MINDMAP_STORAGE_KEY,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2025-01-01T00:00:00.000Z',
        nodes: [{ id: 'r', parentId: null, rootId: 'r', text: 'Old' }],
      }),
    );

    const ctx = createContext({ idb: null, local });
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('localstorage');
    expect(init.fallbackReason).toBe('indexeddb-unavailable');
    expect(init.migrated).toBeNull();
    // Legacy index lacked cached roots; repair fills them in on read.
    expect(init.repaired).toMatchObject({ persisted: true });
    const list = await ctx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['map-b', 'map-a']);
    expect(list[0].roots).toEqual([{ id: 'map-b-root', text: 'Beta root', theme: 1 }]);
    expect(local.getItem(MINDMAP_STORAGE_KEY)).not.toBeNull();

    const loaded = await ctx.storage.getFile('map-a');
    expect(loaded!.name).toBe('Alpha');
    expect(loaded!.nodes).toHaveLength(2);

    const mapC = makeRecord('map-c', 'Gamma', '2026-01-04T00:00:00.000Z');
    await ctx.storage.putFile(mapC);
    const rawIndex = JSON.parse(local.getItem(MINDMAP_FILES_KEY)!) as Array<
      LegacySummary & { roots?: unknown }
    >;
    expect(rawIndex.map((entry) => entry.id)).toEqual(['map-c', 'map-b', 'map-a']);
    expect(rawIndex[0].roots).toEqual([{ id: 'map-c-root', text: 'Gamma root', theme: 1 }]);
    const rawC = JSON.parse(local.getItem(`${MINDMAP_FILE_PREFIX}map-c`)!) as MindMapFileRecord;
    expect(rawC.name).toBe('Gamma');

    await ctx.storage.deleteFile('map-b');
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['map-c', 'map-a']);
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).toBeNull();
    ctx.storage.close();
  });

  it('falls back when IndexedDB opening fails and reports the fallback reason', async () => {
    const ctx = createContext({
      local: new MemoryStorage(),
      faultInjector: (point) =>
        point === 'idb-open' ? new DOMException('blocked', 'SecurityError') : null,
    });
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('localstorage');
    expect(init.fallbackReason).toBe('indexeddb-open-failed');
    expect(await ctx.storage.listFiles()).toEqual([]);
    await ctx.storage.putFile(makeRecord('m', 'M', '2026-01-02T00:00:00.000Z'));
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['m']);
    ctx.storage.close();
  });

  it('rejects initialization when neither backend is available', async () => {
    const unavailable = createMindMapStorage({ indexedDB: null, storage: null });
    await expect(unavailable.initialize()).rejects.toMatchObject({ code: 'unavailable' });

    const throwingStorage: KeyValueStorage = {
      get length(): number {
        throw new DOMException('denied', 'SecurityError');
      },
      key: () => null,
      getItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
      removeItem: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    };
    const blocked = createMindMapStorage({ indexedDB: null, storage: throwingStorage });
    await expect(blocked.initialize()).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('migrates pre-v2 legacy keys into v2 localStorage keys in fallback mode', async () => {
    const singleLocal = new MemoryStorage();
    singleLocal.setRaw(
      MINDMAP_STORAGE_KEY,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2025-12-01T08:00:00.000Z',
        name: 'Fallback single',
        nodes: [{ id: 'r1', parentId: null, rootId: 'r1', text: 'Root', x: 0, y: 0, theme: 0 }],
      }),
    );
    const singleCtx = createContext({ idb: null, local: singleLocal });
    const singleInit = await singleCtx.storage.initialize();
    expect(singleInit.migrated).toEqual({
      from: 'localstorage',
      fileCount: 1,
      skippedLegacyKeys: 0,
      ignoredSingleMap: false,
    });
    const singleList = await singleCtx.storage.listFiles();
    expect(singleList).toHaveLength(1);
    expect(singleList[0].name).toBe('Fallback single');
    expect(singleLocal.getItem(MINDMAP_STORAGE_KEY)).toBeNull();
    expect(singleLocal.getItem(`${MINDMAP_FILE_PREFIX}${singleList[0].id}`)).not.toBeNull();
    singleCtx.storage.close();

    const v1Local = new MemoryStorage();
    const v1a = makeRecord('v1-a', 'V1 A', '2026-01-02T00:00:00.000Z');
    const generic = makeRecord('generic-1', 'Generic', '2026-01-03T00:00:00.000Z', {
      createdAt: '2026-01-03T00:00:00.000Z',
    });
    v1Local.setRaw(`${MINDMAP_FILE_PREFIX_V1}v1-a`, JSON.stringify(legacyFileDocument(v1a)));
    v1Local.setRaw(
      `${MINDMAP_FILE_PREFIX_LEGACY}generic-1`,
      JSON.stringify(legacyFileDocument(generic)),
    );
    v1Local.setRaw(MINDMAP_FILES_KEY_V1, JSON.stringify([legacySummary(v1a, { autoName: true })]));
    const v1Ctx = createContext({ idb: null, local: v1Local });
    const v1Init = await v1Ctx.storage.initialize();
    expect(v1Init.migrated).toMatchObject({
      from: 'localstorage',
      fileCount: 2,
      skippedLegacyKeys: 0,
    });
    expect((await v1Ctx.storage.listFiles()).map((entry) => entry.id).sort()).toEqual([
      'generic-1',
      'v1-a',
    ]);
    expect(v1Local.getItem(`${MINDMAP_FILE_PREFIX_V1}v1-a`)).toBeNull();
    expect(v1Local.getItem(`${MINDMAP_FILE_PREFIX_LEGACY}generic-1`)).toBeNull();
    expect(v1Local.getItem(MINDMAP_FILES_KEY_V1)).toBeNull();
    expect(v1Local.getItem(MINDMAP_FILES_KEY)).not.toBeNull();
    v1Ctx.storage.close();
  });

  it('still migrates legacy data when the v2 fallback index is empty or corrupt', async () => {
    const emptyIndexLocal = new MemoryStorage();
    emptyIndexLocal.setRaw(MINDMAP_FILES_KEY, '[]');
    emptyIndexLocal.setRaw(
      MINDMAP_STORAGE_KEY,
      JSON.stringify({
        app: 'cantstop-mindmap',
        version: 1,
        savedAt: '2025-12-01T08:00:00.000Z',
        name: 'Empty index single',
        nodes: [{ id: 'r1', parentId: null, rootId: 'r1', text: 'Root', x: 0, y: 0, theme: 0 }],
      }),
    );
    const emptyCtx = createContext({ idb: null, local: emptyIndexLocal });
    const emptyInit = await emptyCtx.storage.initialize();
    expect(emptyInit.migrated).toMatchObject({ from: 'localstorage', fileCount: 1 });
    const emptyList = await emptyCtx.storage.listFiles();
    expect(emptyList.map((entry) => entry.name)).toEqual(['Empty index single']);
    expect(emptyIndexLocal.getItem(MINDMAP_STORAGE_KEY)).toBeNull();
    emptyCtx.storage.close();

    const corruptIndexLocal = new MemoryStorage();
    corruptIndexLocal.setRaw(MINDMAP_FILES_KEY, '{not-an-array');
    const v1 = makeRecord('v1-a', 'V1 after corrupt index', '2026-01-02T00:00:00.000Z');
    corruptIndexLocal.setRaw(
      `${MINDMAP_FILE_PREFIX_V1}v1-a`,
      JSON.stringify(legacyFileDocument(v1)),
    );
    const corruptCtx = createContext({ idb: null, local: corruptIndexLocal });
    const corruptInit = await corruptCtx.storage.initialize();
    expect(corruptInit.migrated).toMatchObject({ from: 'localstorage', fileCount: 1 });
    expect((await corruptCtx.storage.listFiles()).map((entry) => entry.name)).toEqual([
      'V1 after corrupt index',
    ]);
    expect(corruptIndexLocal.getItem(`${MINDMAP_FILE_PREFIX_V1}v1-a`)).toBeNull();
    corruptCtx.storage.close();
  });

  it('repairs a corrupt fallback index from documents and recovers orphan documents', async () => {
    const local = new MemoryStorage();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-a`, JSON.stringify(legacyFileDocument(mapA)));
    local.setRaw(`${MINDMAP_FILE_PREFIX}map-b`, JSON.stringify(legacyFileDocument(mapB)));
    local.setRaw(`${MINDMAP_FILE_PREFIX}corrupt`, '{nope');
    local.setRaw(
      MINDMAP_FILES_KEY,
      JSON.stringify([
        legacySummary(makeRecord('ghost', 'Ghost', '2026-01-01T00:00:00.000Z')),
        { id: 'bad-entry' },
      ]),
    );
    const ctx = createContext({ idb: null, local });
    const init = await ctx.storage.initialize();
    expect(init.backend).toBe('localstorage');
    expect(init.repaired).toMatchObject({
      summariesAdded: 2,
      summariesUpdated: 0,
      summariesRemoved: 1,
      corrupt: ['corrupt'],
      persisted: true,
    });
    const list = await ctx.storage.listFiles();
    expect(list.map((entry) => entry.id)).toEqual(['map-b', 'map-a']);
    expect(list[0].roots).toEqual([{ id: 'map-b-root', text: 'Beta root', theme: 1 }]);
    // Corrupt doc key is preserved, orphan index entry removed from the saved index.
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}corrupt`)).toBe('{nope');
    const rawIndex = JSON.parse(local.getItem(MINDMAP_FILES_KEY)!) as LegacySummary[];
    expect(rawIndex.map((entry) => entry.id)).toEqual(['map-b', 'map-a']);
    await expect(ctx.storage.getFile('corrupt')).rejects.toMatchObject({ code: 'corrupt' });
    ctx.storage.close();
  });

  it('rolls back document and index writes when quota is exceeded in fallback mode', async () => {
    const local = new MemoryStorage();
    const ctx = createContext({ idb: null, local });
    await ctx.storage.initialize();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(mapA);

    // 1) Document write itself fails: nothing changes.
    local.maxBytes = local.bytes() + 16;
    const mapB = makeRecord('map-b', 'Beta with a much larger payload', '2026-01-03T00:00:00.000Z');
    await expect(ctx.storage.putFile(mapB)).rejects.toMatchObject({ code: 'quota' });
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).toBeNull();
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    local.maxBytes = Number.POSITIVE_INFINITY;

    // 2) Index write fails after the document was written: roll back the doc.
    let indexFailures = 0;
    local.failWrites = (key) => {
      if (key === MINDMAP_FILES_KEY && indexFailures < 1) {
        indexFailures += 1;
        return quotaError();
      }
      return null;
    };
    await expect(ctx.storage.putFile(mapB)).rejects.toMatchObject({ code: 'quota' });
    local.failWrites = null;
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).toBeNull();
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    const rawIndex = JSON.parse(local.getItem(MINDMAP_FILES_KEY)!) as LegacySummary[];
    expect(rawIndex.map((entry) => entry.id)).toEqual(['map-a']);

    // 3) Overwriting an existing document rolls back to the previous content.
    const oldRaw = local.getItem(`${MINDMAP_FILE_PREFIX}map-a`);
    const oldIndex = local.getItem(MINDMAP_FILES_KEY);
    indexFailures = 0;
    local.failWrites = (key) => {
      if (key === MINDMAP_FILES_KEY && indexFailures < 1) {
        indexFailures += 1;
        return quotaError();
      }
      return null;
    };
    const modified = makeRecord('map-a', 'Alpha modified', '2026-01-05T00:00:00.000Z');
    await expect(ctx.storage.putFile(modified)).rejects.toMatchObject({ code: 'quota' });
    local.failWrites = null;
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-a`)).toBe(oldRaw);
    expect(local.getItem(MINDMAP_FILES_KEY)).toBe(oldIndex);
    expect((await ctx.storage.getFile('map-a'))!.name).toBe('Alpha');
    expect((await ctx.storage.listFiles())[0].name).toBe('Alpha');
    ctx.storage.close();
  });

  it('rolls back batch imports, deletes and preserves orphan docs for read-repair', async () => {
    const local = new MemoryStorage();
    const ctx = createContext({ idb: null, local });
    await ctx.storage.initialize();
    const mapA = makeRecord('map-a', 'Alpha', '2026-01-02T00:00:00.000Z');
    await ctx.storage.putFile(mapA);
    const oldIndex = local.getItem(MINDMAP_FILES_KEY);

    // Batch failure while writing the index rolls back every written document.
    local.failWrites = (key) => (key === MINDMAP_FILES_KEY ? quotaError() : null);
    const mapB = makeRecord('map-b', 'Beta', '2026-01-03T00:00:00.000Z');
    const mapC = makeRecord('map-c', 'Gamma', '2026-01-04T00:00:00.000Z');
    await expect(ctx.storage.putFiles([mapB, mapC])).rejects.toMatchObject({ code: 'quota' });
    local.failWrites = null;
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).toBeNull();
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-c`)).toBeNull();
    expect(local.getItem(MINDMAP_FILES_KEY)).toBe(oldIndex);

    // Delete failure restores the document and the index.
    local.failWrites = (key) => (key === MINDMAP_FILES_KEY ? quotaError() : null);
    await expect(ctx.storage.deleteFile('map-a')).rejects.toMatchObject({ code: 'quota' });
    local.failWrites = null;
    expect(local.getItem(`${MINDMAP_FILE_PREFIX}map-a`)).not.toBeNull();
    expect((await ctx.storage.listFiles()).map((entry) => entry.id)).toEqual(['map-a']);
    ctx.storage.close();

    // If even the rollback fails, the orphan document is recovered by read-repair
    // on the next load rather than being lost.
    const local2 = new MemoryStorage();
    const seedCtx = createContext({ idb: null, local: local2 });
    await seedCtx.storage.initialize();
    await seedCtx.storage.putFile(mapA);
    seedCtx.storage.close();
    const orphanCtx = createContext({ idb: null, local: local2 });
    await orphanCtx.storage.initialize();
    let failIndex = true;
    local2.failWrites = (key) => (key === MINDMAP_FILES_KEY && failIndex ? quotaError() : null);
    local2.failRemoves = (key) => (key === `${MINDMAP_FILE_PREFIX}map-b` ? quotaError() : null);
    await expect(orphanCtx.storage.putFile(mapB)).rejects.toMatchObject({ code: 'quota' });
    failIndex = false;
    local2.failWrites = null;
    local2.failRemoves = null;
    // The document was written but could not be rolled back; the index stayed old.
    expect(local2.getItem(`${MINDMAP_FILE_PREFIX}map-b`)).not.toBeNull();
    orphanCtx.storage.close();

    const recoverCtx = createContext({ idb: null, local: local2 });
    const init = await recoverCtx.storage.initialize();
    expect(init.repaired).toMatchObject({ summariesAdded: 1, persisted: true });
    expect((await recoverCtx.storage.listFiles()).map((entry) => entry.id)).toEqual([
      'map-b',
      'map-a',
    ]);
    expect((await recoverCtx.storage.getFile('map-b'))!.name).toBe('Beta');
    recoverCtx.storage.close();
  });
});

// ---------------------------------------------------------------------------
// Error classification
// ---------------------------------------------------------------------------

describe('classifyStorageError', () => {
  it('classifies browser storage errors', () => {
    expect(classifyStorageError(quotaError())).toMatchObject({ code: 'quota', retryable: true });
    expect(
      classifyStorageError(
        Object.assign(new Error('full'), { name: 'NS_ERROR_DOM_QUOTA_REACHED' }),
      ),
    ).toMatchObject({
      code: 'quota',
    });
    expect(classifyStorageError(Object.assign(new Error('legacy'), { code: 22 }))).toMatchObject({
      code: 'quota',
    });
    expect(classifyStorageError(new DOMException('denied', 'SecurityError'))).toMatchObject({
      code: 'unavailable',
    });
    expect(classifyStorageError(new DOMException('bad', 'DataError'))).toMatchObject({
      code: 'corrupt',
    });
    expect(classifyStorageError(new DOMException('aborted', 'AbortError'))).toMatchObject({
      code: 'transaction',
    });
    expect(classifyStorageError(new Error('mystery'))).toMatchObject({
      code: 'unknown',
      retryable: true,
    });
    const existing = new MindMapStorageError('quota', 'already classified');
    expect(classifyStorageError(existing)).toBe(existing);
  });
});

// ---------------------------------------------------------------------------
// Module-level facade (the functions the UI imports)
// ---------------------------------------------------------------------------

describe('module-level storage API', () => {
  afterEach(() => {
    resetMindMapStorageForTests();
    vi.unstubAllGlobals();
  });

  it('supports create, save, rename, lock, import, repair and delete', async () => {
    const factory = new IDBFactory();
    const local = new MemoryStorage();
    vi.stubGlobal('indexedDB', factory as unknown as IDBFactory);
    vi.stubGlobal('localStorage', local);

    const init = await initializeMindMapStorage();
    expect(init.backend).toBe('indexeddb');
    expect(getMindMapStorageInfo()).toMatchObject({ backend: 'indexeddb', initialized: true });
    expect(await estimateMindMapStorage()).toEqual({});

    const created = await createMindMapFile();
    expect(created.autoName).toBe(true);
    expect(created.name).toBe('Untitled map');
    expect((await listMindMapFiles()).map((entry) => entry.id)).toEqual([created.id]);

    const saved = await saveMindMapFile({
      ...created,
      nodes: [
        { id: 'r', parentId: null, rootId: 'r', text: 'Plan', x: 0, y: 0, theme: 0 },
        { id: 'c', parentId: 'r', rootId: 'r', text: 'Step' },
      ],
    });
    expect(saved.nodeCount).toBe(2);
    expect(saved.rootCount).toBe(1);
    expect(saved.roots).toEqual([{ id: 'r', text: 'Plan', theme: 0 }]);
    expect((await loadMindMapFile(created.id))!.nodes).toHaveLength(2);

    const renamed = await renameMindMapFile(created.id, '  Renamed  ');
    expect(renamed).toMatchObject({ name: 'Renamed', autoName: false });
    expect(await renameMindMapFile(created.id, '   ')).toBeNull();
    const locked = await setMindMapFileLocked(created.id, true);
    expect(locked).toMatchObject({ locked: true });
    const reloaded = await loadMindMapFile(created.id);
    expect(reloaded).toMatchObject({ name: 'Renamed', locked: true, autoName: false });

    const doc = {
      app: 'cantstop-mindmap' as const,
      version: 1 as const,
      savedAt: '2026-02-01T00:00:00.000Z',
      name: 'Imported',
      nodes: [
        { id: 'ir', parentId: null, rootId: 'ir', text: 'Imported root', x: 0, y: 0, theme: 0 },
      ],
    };
    const fromDoc = await createMindMapFileFromDocument(doc);
    expect(fromDoc.name).toBe('Imported');
    expect(fromDoc.autoName).toBe(false);

    const imported = await importMindMapEntries([
      {
        document: { ...doc, name: 'Backup entry' },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
        autoName: true,
        locked: true,
      },
    ]);
    expect(imported[0]).toMatchObject({
      name: 'Backup entry',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      autoName: true,
      locked: true,
    });
    expect(imported[0].roots).toEqual([{ id: 'ir', text: 'Imported root', theme: 0 }]);

    const all = await listMindMapFiles();
    expect(all).toHaveLength(3);
    expect((await repairMindMapIndex()).persisted).toBe(true);

    // Journal facade writes and clears the shared key.
    expect(writeMindMapPendingJournal(saved, 'facade-token')).toBe(true);
    expect(local.getItem(MINDMAP_PENDING_KEY)).not.toBeNull();
    expect(readMindMapPendingJournal()?.record.id).toBe(saved.id);
    clearMindMapPendingJournal({ updatedAt: saved.updatedAt, token: 'facade-token' });
    expect(local.getItem(MINDMAP_PENDING_KEY)).toBeNull();

    await deleteMindMapFile(fromDoc.id);
    expect((await listMindMapFiles()).map((entry) => entry.id)).not.toContain(fromDoc.id);
  });
});
