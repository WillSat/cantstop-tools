import { uid } from './utils';
import {
  cleanMindMapFileName,
  createMindMapFileRecord,
  defaultMindMapFileName,
  normalizeDocument,
  normalizeMindMapFileRecord,
  normalizeMindMapFileSummary,
  summarizeMindMapFile,
  summariesEqual,
  MINDMAP_MAX_FILE_NAME,
  type MindMapAppearance,
  type MindMapDocument,
  type MindMapFileRecord,
  type MindMapFileSummary,
  type MindMapImportFile,
  type MindMapNode,
  type MindMapViewport,
} from './mindmapDocument';

// ---------------------------------------------------------------------------
// Storage keys
// ---------------------------------------------------------------------------

/** Legacy single-map document key (pre multi-file mind maps). */
export const MINDMAP_STORAGE_KEY = 'cantstop-mindmap-v1';
/** Current localStorage index key. Also the fallback backend's index key. */
export const MINDMAP_FILES_KEY = 'cantstop-mindmap-files-v2';
/** Current localStorage document prefix. Also the fallback backend's prefix. */
export const MINDMAP_FILE_PREFIX = 'cantstop-mindmap-file-v2-';
/** Older v1 index/document keys mentioned by older builds. */
export const MINDMAP_FILES_KEY_V1 = 'cantstop-mindmap-files-v1';
export const MINDMAP_FILE_PREFIX_V1 = 'cantstop-mindmap-file-v1-';
/** Unversioned `cantstop-mindmap-file-*` keys from the earliest file builds. */
export const MINDMAP_FILE_PREFIX_LEGACY = 'cantstop-mindmap-file-';
/** Best-effort unload journal for the latest unsaved snapshot. */
export const MINDMAP_PENDING_KEY = 'cantstop-mindmap-pending-v1';
export const MINDMAP_DB_NAME = 'cantstop-mindmap';
export const MINDMAP_DB_VERSION = 1;

const FILES_STORE = 'files';
const SUMMARIES_STORE = 'summaries';
const META_STORE = 'meta';
const MIGRATION_META_KEY = 'migration';
const PENDING_APP = 'cantstop-mindmap-pending';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type MindMapStorageErrorCode =
  'quota' | 'unavailable' | 'transaction' | 'corrupt' | 'unknown';

export interface MindMapStorageErrorOptions {
  cause?: unknown;
  detail?: string;
}

/** Classified storage failure surfaced to the UI with actionable copy. */
export class MindMapStorageError extends Error {
  readonly code: MindMapStorageErrorCode;
  readonly retryable: boolean;
  readonly detail?: string;

  constructor(
    code: MindMapStorageErrorCode,
    message: string,
    options: MindMapStorageErrorOptions = {},
  ) {
    super(message);
    this.name = 'MindMapStorageError';
    this.code = code;
    this.retryable = code === 'quota' || code === 'transaction' || code === 'unknown';
    this.detail = options.detail;
    if (options.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

/** Map browser DOMException / IDB / localStorage failures to a stable code. */
export function classifyStorageError(error: unknown): MindMapStorageError {
  if (error instanceof MindMapStorageError) return error;
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const numericCode =
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof (error as { code?: unknown }).code === 'number'
      ? (error as { code: number }).code
      : undefined;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unknown storage error';
  const quota =
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    numericCode === 22 ||
    numericCode === 1014 ||
    /quota/i.test(message) ||
    /storage.*full/i.test(message);
  if (quota) return new MindMapStorageError('quota', message, { cause: error });
  if (name === 'DataError' || /corrupt|invalid.*data/i.test(message)) {
    return new MindMapStorageError('corrupt', message, { cause: error });
  }
  if (
    name === 'SecurityError' ||
    name === 'NotAllowedError' ||
    name === 'InvalidStateError' ||
    name === 'VersionError' ||
    /unavailable|blocked|denied|not allowed|disabled|read-only/i.test(message)
  ) {
    return new MindMapStorageError('unavailable', message, { cause: error });
  }
  if (
    name === 'AbortError' ||
    name === 'TransactionInactiveError' ||
    name === 'UnknownError' ||
    name === 'ConstraintError'
  ) {
    return new MindMapStorageError('transaction', message, { cause: error });
  }
  return new MindMapStorageError('unknown', message, { cause: error });
}

// ---------------------------------------------------------------------------
// Public result / info types
// ---------------------------------------------------------------------------

export type MindMapStorageBackendKind = 'indexeddb' | 'localstorage';

export interface MindMapStorageRepairResult {
  summariesAdded: number;
  summariesUpdated: number;
  summariesRemoved: number;
  corrupt: string[];
  /** False when the repaired index could not be written back (e.g. quota). */
  persisted: boolean;
  warning?: MindMapStorageError;
}

export interface MindMapStorageMigrationResult {
  from: 'localstorage';
  fileCount: number;
  /** Legacy keys that could not be parsed; they are left untouched. */
  skippedLegacyKeys: number;
  /** A legacy single-map key was present alongside file data and left alone. */
  ignoredSingleMap: boolean;
}

export interface MindMapStorageInitResult {
  backend: MindMapStorageBackendKind;
  fallbackReason: string | null;
  migrated: MindMapStorageMigrationResult | null;
  repaired: MindMapStorageRepairResult | null;
  recoveredJournal: boolean;
  /** Non-fatal storage warning that the UI should surface. */
  warning: MindMapStorageError | null;
  /** Set when the unload journal could not be applied; it is kept for retry. */
  journalWarning: MindMapStorageError | null;
}

export interface MindMapStorageEstimate {
  usage?: number;
  quota?: number;
  persisted?: boolean;
}

export interface MindMapStorageInfo extends MindMapStorageEstimate {
  backend: MindMapStorageBackendKind | null;
  fallbackReason: string | null;
  initialized: boolean;
  warning: MindMapStorageError | null;
}

// ---------------------------------------------------------------------------
// Options / test seams
// ---------------------------------------------------------------------------

export interface KeyValueStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Test seam used by the automated tests to simulate IndexedDB failures that
 * `fake-indexeddb` cannot produce on its own (mostly quota exhaustion and
 * mid-transaction aborts). Production code never supplies this option.
 */
export type MindMapStorageFaultPoint =
  | 'idb-open'
  | 'idb-migrate'
  | 'idb-put-file'
  | 'idb-after-file-before-summary'
  | 'idb-delete-file'
  | 'idb-batch-after-first'
  | 'idb-repair';

export interface MindMapStorageOptions {
  indexedDB?: IDBFactory | null;
  storage?: KeyValueStorage | null;
  now?: () => string;
  faultInjector?: (point: MindMapStorageFaultPoint) => Error | null | undefined;
}

function defaultNow(): string {
  return new Date().toISOString();
}

function resolveBrowserStorage(): KeyValueStorage | null {
  try {
    if (typeof window !== 'undefined') {
      const storage = window.localStorage;
      if (storage) return storage;
    }
  } catch {
    /* Access to localStorage can throw in blocked/private contexts. */
  }
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const storage = (globalThis as { localStorage?: KeyValueStorage }).localStorage;
      if (storage) return storage;
    }
  } catch {
    /* ignore */
  }
  return null;
}

function resolveBrowserIndexedDb(): IDBFactory | null {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) return indexedDB;
  } catch {
    /* ignore */
  }
  try {
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
  } catch {
    /* ignore */
  }
  return null;
}

function sortSummaries(list: MindMapFileSummary[]): MindMapFileSummary[] {
  return [...list].sort(
    (a, b) =>
      b.updatedAt.localeCompare(a.updatedAt) ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

function isQuotaOrStorageError(error: unknown): MindMapStorageError {
  return classifyStorageError(error);
}

// ---------------------------------------------------------------------------
// Pending unload journal (localStorage, best-effort)
// ---------------------------------------------------------------------------

interface PendingJournalPayload {
  app: typeof PENDING_APP;
  version: 1;
  token: string;
  record: MindMapFileRecord;
}

interface ParsedPendingJournal {
  token: string;
  record: MindMapFileRecord;
}

function parsePendingJournal(raw: string | null): ParsedPendingJournal | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingJournalPayload>;
    if (
      !parsed ||
      parsed.app !== PENDING_APP ||
      parsed.version !== 1 ||
      typeof parsed.token !== 'string' ||
      !parsed.record
    ) {
      return null;
    }
    const record = normalizeMindMapFileRecord(parsed.record);
    if (!record) return null;
    return { token: parsed.token, record };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Legacy localStorage migration
// ---------------------------------------------------------------------------

interface LegacyReadResult {
  records: MindMapFileRecord[];
  keysToRemove: string[];
  skippedKeys: string[];
  ignoredSingleMap: boolean;
}

function storageKeys(storage: KeyValueStorage): string[] {
  const keys: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key) keys.push(key);
    }
  } catch {
    /* Unreadable storage behaves like empty legacy data. */
  }
  return keys;
}

function readLegacyIndex(storage: KeyValueStorage, key: string): MindMapFileSummary[] {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const entries: MindMapFileSummary[] = [];
    for (const entry of parsed) {
      const summary = normalizeMindMapFileSummary(entry);
      if (summary) entries.push(summary);
    }
    return entries;
  } catch {
    return [];
  }
}

function legacyDocumentKeyInfo(
  key: string,
  includeCurrentV2: boolean,
): { prefix: string; priority: number } | null {
  if (includeCurrentV2 && key.startsWith(MINDMAP_FILE_PREFIX)) {
    return { prefix: MINDMAP_FILE_PREFIX, priority: 0 };
  }
  if (key.startsWith(MINDMAP_FILE_PREFIX_V1)) {
    return { prefix: MINDMAP_FILE_PREFIX_V1, priority: 1 };
  }
  if (key.startsWith(MINDMAP_FILE_PREFIX_LEGACY)) {
    return { prefix: MINDMAP_FILE_PREFIX_LEGACY, priority: 2 };
  }
  return null;
}

function laterIso(first: unknown, second: unknown): string | undefined {
  const a = typeof first === 'string' && first ? first : undefined;
  const b = typeof second === 'string' && second ? second : undefined;
  if (!a) return b;
  if (!b) return a;
  return a >= b ? a : b;
}

/**
 * Read every legacy localStorage-based map format.
 *
 * Documents stored in a file key are authoritative; the legacy index (v2 then
 * v1) supplies metadata for the older document-per-file payload shape and is
 * also used to find docs. File keys that exist without an index entry are
 * recovered too, repairing partial writes from the previous localStorage
 * implementation. Keys whose content cannot be parsed are never deleted.
 */
function readLegacyRecords(
  storage: KeyValueStorage,
  options: { includeCurrentV2: boolean },
): LegacyReadResult {
  const { includeCurrentV2 } = options;
  const keys = storageKeys(storage);
  const summaries = new Map<string, MindMapFileSummary>();
  const indexKeysToRemove: string[] = [];
  if (includeCurrentV2 && keys.includes(MINDMAP_FILES_KEY)) {
    for (const summary of readLegacyIndex(storage, MINDMAP_FILES_KEY)) {
      summaries.set(summary.id, summary);
    }
    indexKeysToRemove.push(MINDMAP_FILES_KEY);
  }
  if (keys.includes(MINDMAP_FILES_KEY_V1)) {
    for (const summary of readLegacyIndex(storage, MINDMAP_FILES_KEY_V1)) {
      if (!summaries.has(summary.id)) summaries.set(summary.id, summary);
    }
    indexKeysToRemove.push(MINDMAP_FILES_KEY_V1);
  }

  const candidates: Array<{ key: string; id: string; priority: number }> = [];
  for (const key of keys) {
    const info = legacyDocumentKeyInfo(key, includeCurrentV2);
    if (!info) continue;
    const id = key.slice(info.prefix.length);
    if (!id) continue;
    candidates.push({ key, id, priority: info.priority });
  }
  candidates.sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key));

  const records: MindMapFileRecord[] = [];
  const seenIds = new Set<string>();
  const keysToRemove: string[] = [];
  const skippedKeys: string[] = [];

  for (const candidate of candidates) {
    if (seenIds.has(candidate.id)) continue;
    let raw: string | null;
    try {
      raw = storage.getItem(candidate.key);
    } catch {
      raw = null;
    }
    if (raw === null) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      skippedKeys.push(candidate.key);
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      skippedKeys.push(candidate.key);
      continue;
    }
    const rawObject = parsed as Record<string, unknown>;
    const summary = summaries.get(candidate.id);
    const isFullRecord =
      typeof rawObject.id === 'string' &&
      rawObject.id === candidate.id &&
      typeof rawObject.createdAt === 'string';
    const rawName =
      typeof rawObject.name === 'string' && rawObject.name.trim() ? rawObject.name : undefined;
    const rawCreatedAt =
      typeof rawObject.createdAt === 'string' && rawObject.createdAt
        ? rawObject.createdAt
        : undefined;
    const rawUpdatedAt =
      typeof rawObject.updatedAt === 'string' && rawObject.updatedAt
        ? rawObject.updatedAt
        : typeof rawObject.savedAt === 'string' && rawObject.savedAt
          ? rawObject.savedAt
          : undefined;
    const merged: Record<string, unknown> = isFullRecord
      ? {
          ...rawObject,
          name: rawName ?? summary?.name,
          createdAt: rawCreatedAt ?? summary?.createdAt,
          updatedAt: laterIso(rawUpdatedAt, summary?.updatedAt),
          autoName:
            typeof rawObject.autoName === 'boolean' ? rawObject.autoName : summary?.autoName,
          locked: typeof rawObject.locked === 'boolean' ? rawObject.locked : summary?.locked,
        }
      : {
          ...rawObject,
          id: candidate.id,
          // Old document-per-file payloads carried nodes/name/locked/savedAt;
          // the index supplied createdAt/updatedAt/autoName. Recover partial
          // writes by taking the newer timestamp and preferring the doc name.
          name: rawName ?? summary?.name,
          createdAt: summary?.createdAt ?? rawCreatedAt,
          updatedAt: laterIso(rawUpdatedAt, summary?.updatedAt),
          autoName: summary?.autoName,
          locked: typeof rawObject.locked === 'boolean' ? rawObject.locked : summary?.locked,
        };
    const record = normalizeMindMapFileRecord(merged, candidate.id);
    if (!record) {
      skippedKeys.push(candidate.key);
      continue;
    }
    // The storage key is authoritative for the id.
    record.id = candidate.id;
    seenIds.add(candidate.id);
    records.push(record);
    keysToRemove.push(candidate.key);
  }

  let ignoredSingleMap = false;
  const singleMapKey = keys.includes(MINDMAP_STORAGE_KEY);
  if (records.length === 0 && singleMapKey) {
    let raw: string | null;
    try {
      raw = storage.getItem(MINDMAP_STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (raw !== null) {
      let document: MindMapDocument | null;
      try {
        document = normalizeDocument(JSON.parse(raw));
      } catch {
        document = null;
      }
      if (document) {
        const firstRoot = document.nodes.find((node) => node.parentId === null);
        const name =
          document.name?.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
          firstRoot?.text.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
          defaultMindMapFileName();
        const savedAt = document.savedAt;
        const record = createMindMapFileRecord({
          id: uid(),
          name,
          createdAt: savedAt,
          updatedAt: savedAt,
          autoName: false,
          locked: false,
          appearance: document.appearance,
          viewport: document.viewport,
          nodes: document.nodes,
        });
        records.push(record);
        keysToRemove.push(MINDMAP_STORAGE_KEY);
      } else {
        skippedKeys.push(MINDMAP_STORAGE_KEY);
      }
    }
  } else if (records.length > 0 && singleMapKey) {
    // Old single-map data remains when the multi-file index already exists;
    // leave it untouched rather than importing a duplicate file.
    ignoredSingleMap = true;
  }

  keysToRemove.push(...indexKeysToRemove);
  return { records, keysToRemove, skippedKeys, ignoredSingleMap };
}

function removeLegacyKeys(storage: KeyValueStorage, keys: string[]): void {
  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      /* Best effort; the migration marker prevents duplicate imports. */
    }
  }
}

// ---------------------------------------------------------------------------
// IndexedDB helpers
// ---------------------------------------------------------------------------

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'));
    tx.onerror = () => {
      /* The abort event follows and carries the error. */
    };
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let done = false;
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(MINDMAP_DB_NAME, MINDMAP_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SUMMARIES_STORE)) {
        db.createObjectStore(SUMMARIES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (done) {
        // A blocked request can still succeed after we rejected it; close it.
        try {
          db.close();
        } catch {
          /* ignore */
        }
        return;
      }
      done = true;
      resolve(db);
    };
    request.onerror = () => {
      if (done) return;
      done = true;
      reject(request.error ?? new Error('Could not open map storage'));
    };
    request.onblocked = () => {
      if (done) return;
      done = true;
      reject(
        Object.assign(new Error('Map storage is blocked by another tab'), {
          name: 'SecurityError',
        }),
      );
    };
  });
}

async function readStore(
  tx: IDBTransaction,
  storeName: string,
): Promise<{ keys: IDBValidKey[]; values: unknown[] }> {
  const store = tx.objectStore(storeName);
  const [keys, values] = await Promise.all([
    requestToPromise(store.getAllKeys()),
    requestToPromise(store.getAll()),
  ]);
  return { keys, values };
}

interface MigrationMeta {
  key: typeof MIGRATION_META_KEY;
  done: true;
  at: string;
  source: 'legacy' | 'fresh';
  fileCount: number;
}

function normalizeMigrationMeta(value: unknown): MigrationMeta | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<MigrationMeta>;
  if (raw.key !== MIGRATION_META_KEY || raw.done !== true || typeof raw.at !== 'string') {
    return null;
  }
  return {
    key: MIGRATION_META_KEY,
    done: true,
    at: raw.at,
    source: raw.source === 'legacy' ? 'legacy' : 'fresh',
    fileCount:
      typeof raw.fileCount === 'number' && Number.isFinite(raw.fileCount) ? raw.fileCount : 0,
  };
}

interface StorageBackend {
  readonly kind: MindMapStorageBackendKind;
  listSummaries(): Promise<MindMapFileSummary[]>;
  getFile(id: string): Promise<MindMapFileRecord | null>;
  putFile(record: MindMapFileRecord): Promise<void>;
  putFiles(records: MindMapFileRecord[]): Promise<void>;
  deleteFile(id: string): Promise<void>;
  repair(): Promise<MindMapStorageRepairResult>;
  close(): void;
}

interface IndexedDbBackendOptions {
  db: IDBDatabase;
  faultInjector?: (point: MindMapStorageFaultPoint) => Error | null | undefined;
}

class IndexedDbBackend implements StorageBackend {
  readonly kind = 'indexeddb' as const;
  private readonly db: IDBDatabase;
  private readonly faultInjector?: (point: MindMapStorageFaultPoint) => Error | null | undefined;
  private repairWarning: MindMapStorageError | null = null;

  constructor(options: IndexedDbBackendOptions) {
    this.db = options.db;
    this.faultInjector = options.faultInjector;
  }

  private inject(point: MindMapStorageFaultPoint): Error | null {
    const fault = this.faultInjector?.(point);
    return fault ?? null;
  }

  private mapError(error: unknown): MindMapStorageError {
    return isQuotaOrStorageError(error);
  }

  async getMigrationMeta(): Promise<MigrationMeta | null> {
    const tx = this.db.transaction(META_STORE, 'readonly');
    const raw = await requestToPromise(tx.objectStore(META_STORE).get(MIGRATION_META_KEY));
    return normalizeMigrationMeta(raw);
  }

  async setMigrationMeta(meta: MigrationMeta): Promise<void> {
    const tx = this.db.transaction(META_STORE, 'readwrite');
    tx.objectStore(META_STORE).put(meta);
    await waitForTransaction(tx);
  }

  async hasFiles(): Promise<boolean> {
    const tx = this.db.transaction(FILES_STORE, 'readonly');
    const keys = await requestToPromise(tx.objectStore(FILES_STORE).getAllKeys());
    return keys.length > 0;
  }

  async importLegacy(records: MindMapFileRecord[], meta: MigrationMeta): Promise<void> {
    const fault = this.inject('idb-migrate');
    if (fault) throw this.mapError(fault);
    const tx = this.db.transaction([FILES_STORE, SUMMARIES_STORE, META_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    txDone.catch(() => undefined);
    try {
      const files = tx.objectStore(FILES_STORE);
      const summaries = tx.objectStore(SUMMARIES_STORE);
      for (const record of records) {
        files.put(record);
        summaries.put(summarizeMindMapFile(record));
      }
      tx.objectStore(META_STORE).put(meta);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* already finished */
      }
      await txDone.catch(() => undefined);
      throw this.mapError(error);
    }
    try {
      await txDone;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  private async deriveSummariesFromFiles(): Promise<MindMapFileSummary[]> {
    const tx = this.db.transaction(FILES_STORE, 'readonly');
    const { keys, values } = await readStore(tx, FILES_STORE);
    const summaries: MindMapFileSummary[] = [];
    for (let index = 0; index < values.length; index += 1) {
      const key = String(keys[index] ?? '');
      const record = normalizeMindMapFileRecord(values[index], key);
      if (record) summaries.push(summarizeMindMapFile(record));
    }
    return sortSummaries(summaries);
  }

  async listSummaries(): Promise<MindMapFileSummary[]> {
    if (this.repairWarning) {
      // Index writes could not be persisted; derive a consistent list from the
      // authoritative documents so the user can still open and export maps.
      return this.deriveSummariesFromFiles();
    }
    const tx = this.db.transaction(SUMMARIES_STORE, 'readonly');
    const raw = await requestToPromise(tx.objectStore(SUMMARIES_STORE).getAll());
    const summaries: MindMapFileSummary[] = [];
    for (const entry of raw) {
      const summary = normalizeMindMapFileSummary(entry);
      if (summary) summaries.push(summary);
    }
    return sortSummaries(summaries);
  }

  async getFile(id: string): Promise<MindMapFileRecord | null> {
    const tx = this.db.transaction(FILES_STORE, 'readonly');
    const raw = await requestToPromise(tx.objectStore(FILES_STORE).get(id));
    if (raw === undefined) return null;
    const record = normalizeMindMapFileRecord(raw, id);
    if (!record) {
      throw new MindMapStorageError('corrupt', `Stored map ${id} could not be read.`);
    }
    record.id = id;
    return record;
  }

  async putFile(record: MindMapFileRecord): Promise<void> {
    const fault = this.inject('idb-put-file');
    if (fault) throw this.mapError(fault);
    const tx = this.db.transaction([FILES_STORE, SUMMARIES_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    txDone.catch(() => undefined);
    try {
      tx.objectStore(FILES_STORE).put(record);
      const midFault = this.inject('idb-after-file-before-summary');
      if (midFault) {
        // Simulates a quota/abort between the document and index writes; the
        // transaction must roll back so neither half is visible.
        try {
          tx.abort();
        } catch {
          /* ignore */
        }
        await txDone.catch(() => undefined);
        throw this.mapError(midFault);
      }
      tx.objectStore(SUMMARIES_STORE).put(summarizeMindMapFile(record));
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* already aborted */
      }
      await txDone.catch(() => undefined);
      throw this.mapError(error);
    }
    try {
      await txDone;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async putFiles(records: MindMapFileRecord[]): Promise<void> {
    if (records.length === 0) return;
    const tx = this.db.transaction([FILES_STORE, SUMMARIES_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    txDone.catch(() => undefined);
    try {
      const files = tx.objectStore(FILES_STORE);
      const summaries = tx.objectStore(SUMMARIES_STORE);
      for (let index = 0; index < records.length; index += 1) {
        const record = records[index];
        files.put(record);
        summaries.put(summarizeMindMapFile(record));
        if (index === 0) {
          const batchFault = this.inject('idb-batch-after-first');
          if (batchFault) {
            try {
              tx.abort();
            } catch {
              /* ignore */
            }
            await txDone.catch(() => undefined);
            throw this.mapError(batchFault);
          }
        }
      }
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* already aborted */
      }
      await txDone.catch(() => undefined);
      throw this.mapError(error);
    }
    try {
      await txDone;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async deleteFile(id: string): Promise<void> {
    const fault = this.inject('idb-delete-file');
    if (fault) throw this.mapError(fault);
    const tx = this.db.transaction([FILES_STORE, SUMMARIES_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    txDone.catch(() => undefined);
    try {
      tx.objectStore(FILES_STORE).delete(id);
      tx.objectStore(SUMMARIES_STORE).delete(id);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* ignore */
      }
      await txDone.catch(() => undefined);
      throw this.mapError(error);
    }
    try {
      await txDone;
    } catch (error) {
      throw this.mapError(error);
    }
  }

  async repair(): Promise<MindMapStorageRepairResult> {
    const empty: MindMapStorageRepairResult = {
      summariesAdded: 0,
      summariesUpdated: 0,
      summariesRemoved: 0,
      corrupt: [],
      persisted: true,
    };
    const injected = this.inject('idb-repair');
    if (injected) {
      const warning = this.mapError(injected);
      this.repairWarning = warning;
      return { ...empty, persisted: false, warning };
    }
    let added = 0;
    let updated = 0;
    let removed = 0;
    const corrupt: string[] = [];
    const tx = this.db.transaction([FILES_STORE, SUMMARIES_STORE], 'readwrite');
    const txDone = waitForTransaction(tx);
    txDone.catch(() => undefined);
    try {
      const files = await readStore(tx, FILES_STORE);
      const rawSummaries = await readStore(tx, SUMMARIES_STORE);
      const desired = new Map<string, MindMapFileSummary>();
      for (let index = 0; index < files.values.length; index += 1) {
        const key = String(files.keys[index] ?? '');
        const record = normalizeMindMapFileRecord(files.values[index], key);
        if (!record) {
          corrupt.push(key);
          continue;
        }
        record.id = key;
        desired.set(key, summarizeMindMapFile(record));
      }
      const existing = new Map<string, MindMapFileSummary>();
      const existingIds = new Set<string>();
      for (const raw of rawSummaries.values) {
        if (!raw || typeof raw !== 'object') continue;
        const id = (raw as { id?: unknown }).id;
        if (typeof id !== 'string' || !id) continue;
        existingIds.add(id);
        const summary = normalizeMindMapFileSummary(raw);
        if (summary) existing.set(id, summary);
      }
      const toPut: MindMapFileSummary[] = [];
      for (const [id, summary] of desired) {
        const previous = existing.get(id);
        if (!previous) {
          added += 1;
          toPut.push(summary);
        } else if (!summariesEqual(previous, summary)) {
          updated += 1;
          toPut.push(summary);
        }
      }
      const toDelete: string[] = [];
      for (const id of existingIds) {
        if (!desired.has(id)) {
          removed += 1;
          toDelete.push(id);
        }
      }
      if (toPut.length > 0 || toDelete.length > 0) {
        const summaryStore = tx.objectStore(SUMMARIES_STORE);
        for (const summary of toPut) summaryStore.put(summary);
        for (const id of toDelete) summaryStore.delete(id);
      }
      await txDone;
      this.repairWarning = null;
      return {
        summariesAdded: added,
        summariesUpdated: updated,
        summariesRemoved: removed,
        corrupt,
        persisted: true,
      };
    } catch (error) {
      try {
        tx.abort();
      } catch {
        /* already aborted */
      }
      await txDone.catch(() => undefined);
      const warning = this.mapError(error);
      this.repairWarning = warning;
      return {
        summariesAdded: 0,
        summariesUpdated: 0,
        summariesRemoved: 0,
        corrupt,
        persisted: false,
        warning,
      };
    }
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      /* ignore */
    }
  }
}

// ---------------------------------------------------------------------------
// localStorage fallback backend
// ---------------------------------------------------------------------------

interface FallbackReconcileResult {
  summaries: MindMapFileSummary[];
  added: number;
  updated: number;
  removed: number;
  corrupt: string[];
  indexChanged: boolean;
  indexRaw: string | null;
  docIds: string[];
}

function parseFallbackIndex(raw: string | null): MindMapFileSummary[] | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;
    const entries: MindMapFileSummary[] = [];
    for (const entry of parsed) {
      const summary = normalizeMindMapFileSummary(entry);
      if (summary) entries.push(summary);
    }
    return entries;
  } catch {
    return null;
  }
}

interface FallbackDocRead {
  status: 'missing' | 'corrupt' | 'ok';
  record?: MindMapFileRecord;
}

function readFallbackDoc(storage: KeyValueStorage, id: string): FallbackDocRead {
  let raw: string | null;
  try {
    raw = storage.getItem(`${MINDMAP_FILE_PREFIX}${id}`);
  } catch (error) {
    throw isQuotaOrStorageError(error);
  }
  if (raw === null) return { status: 'missing' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'corrupt' };
  }
  const record = normalizeMindMapFileRecord(parsed, id);
  if (!record) return { status: 'corrupt' };
  record.id = id;
  return { status: 'ok', record };
}

function scanFallbackDocIds(storage: KeyValueStorage): string[] {
  const ids: string[] = [];
  for (const key of storageKeys(storage)) {
    if (!key.startsWith(MINDMAP_FILE_PREFIX)) continue;
    const id = key.slice(MINDMAP_FILE_PREFIX.length);
    if (id) ids.push(id);
  }
  return ids.sort();
}

function reconcileFallback(storage: KeyValueStorage): FallbackReconcileResult {
  const docIds = scanFallbackDocIds(storage);
  const desired = new Map<string, MindMapFileSummary>();
  const corrupt: string[] = [];
  for (const id of docIds) {
    let read: FallbackDocRead;
    try {
      read = readFallbackDoc(storage, id);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    if (read.status === 'ok' && read.record) {
      desired.set(id, summarizeMindMapFile(read.record));
    } else if (read.status === 'corrupt') {
      corrupt.push(id);
    }
  }
  let indexRaw: string | null;
  try {
    indexRaw = storage.getItem(MINDMAP_FILES_KEY);
  } catch (error) {
    throw isQuotaOrStorageError(error);
  }
  const parsedIndex = parseFallbackIndex(indexRaw);
  const existing = new Map<string, MindMapFileSummary>();
  for (const summary of parsedIndex ?? []) existing.set(summary.id, summary);

  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const [id, summary] of desired) {
    const previous = existing.get(id);
    if (!previous) added += 1;
    else if (!summariesEqual(previous, summary)) updated += 1;
  }
  for (const id of existing.keys()) {
    if (!desired.has(id)) removed += 1;
  }
  const summaries = sortSummaries([...desired.values()]);
  const targetRaw = summaries.length > 0 || indexRaw !== null ? JSON.stringify(summaries) : null;
  return {
    summaries,
    added,
    updated,
    removed,
    corrupt,
    indexChanged: targetRaw !== null && targetRaw !== indexRaw,
    indexRaw,
    docIds,
  };
}

interface LocalStorageBackendOptions {
  storage: KeyValueStorage;
}

class LocalStorageBackend implements StorageBackend {
  readonly kind = 'localstorage' as const;
  private readonly storage: KeyValueStorage;

  constructor(options: LocalStorageBackendOptions) {
    this.storage = options.storage;
  }

  private buildNextIndex(record: MindMapFileRecord): {
    next: MindMapFileSummary[];
    previousRaw: string | null;
  } {
    let previousRaw: string | null;
    try {
      previousRaw = this.storage.getItem(MINDMAP_FILES_KEY);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    const existing = parseFallbackIndex(previousRaw) ?? reconcileFallback(this.storage).summaries;
    const next = sortSummaries([
      ...existing.filter((entry) => entry.id !== record.id),
      summarizeMindMapFile(record),
    ]);
    return { next, previousRaw };
  }

  private restoreKey(key: string, previous: string | null): void {
    try {
      if (previous === null) this.storage.removeItem(key);
      else this.storage.setItem(key, previous);
    } catch {
      /* Rollback is best effort; the next read-repair reconciles docs. */
    }
  }

  async listSummaries(): Promise<MindMapFileSummary[]> {
    const reconciled = reconcileFallback(this.storage);
    if (reconciled.indexChanged) {
      try {
        this.storage.setItem(MINDMAP_FILES_KEY, JSON.stringify(reconciled.summaries));
      } catch {
        // Read-repair could not be persisted (usually quota); still return the
        // consistent in-memory list so maps can be opened and exported.
      }
    }
    return reconciled.summaries;
  }

  async getFile(id: string): Promise<MindMapFileRecord | null> {
    const read = readFallbackDoc(this.storage, id);
    if (read.status === 'missing') return null;
    if (read.status === 'corrupt' || !read.record) {
      throw new MindMapStorageError('corrupt', `Stored map ${id} could not be read.`);
    }
    return read.record;
  }

  async putFile(record: MindMapFileRecord): Promise<void> {
    const docKey = `${MINDMAP_FILE_PREFIX}${record.id}`;
    const serialized = JSON.stringify(record);
    let previousDoc: string | null;
    try {
      previousDoc = this.storage.getItem(docKey);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    const { next, previousRaw } = this.buildNextIndex(record);
    try {
      this.storage.setItem(docKey, serialized);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    try {
      this.storage.setItem(MINDMAP_FILES_KEY, JSON.stringify(next));
    } catch (error) {
      // Roll the document back so file + index stay consistent; if rollback
      // itself fails the orphan doc is still recovered by read-repair later.
      this.restoreKey(docKey, previousDoc);
      this.restoreKey(MINDMAP_FILES_KEY, previousRaw);
      throw isQuotaOrStorageError(error);
    }
  }

  async putFiles(records: MindMapFileRecord[]): Promise<void> {
    if (records.length === 0) return;
    const previousDocs = new Map<string, string | null>();
    let previousIndex: string | null;
    try {
      previousIndex = this.storage.getItem(MINDMAP_FILES_KEY);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    const existing = parseFallbackIndex(previousIndex) ?? reconcileFallback(this.storage).summaries;
    const merged = new Map(existing.map((entry) => [entry.id, entry]));
    try {
      for (const record of records) {
        const key = `${MINDMAP_FILE_PREFIX}${record.id}`;
        previousDocs.set(key, this.storage.getItem(key));
        this.storage.setItem(key, JSON.stringify(record));
        merged.set(record.id, summarizeMindMapFile(record));
      }
      const next = sortSummaries([...merged.values()]);
      this.storage.setItem(MINDMAP_FILES_KEY, JSON.stringify(next));
    } catch (error) {
      // Restore the index first, then every document we touched.
      this.restoreKey(MINDMAP_FILES_KEY, previousIndex);
      for (const [key, previous] of previousDocs) this.restoreKey(key, previous);
      throw isQuotaOrStorageError(error);
    }
  }

  async deleteFile(id: string): Promise<void> {
    const docKey = `${MINDMAP_FILE_PREFIX}${id}`;
    let previousDoc: string | null;
    let previousIndex: string | null;
    try {
      previousDoc = this.storage.getItem(docKey);
      previousIndex = this.storage.getItem(MINDMAP_FILES_KEY);
    } catch (error) {
      throw isQuotaOrStorageError(error);
    }
    const existing = parseFallbackIndex(previousIndex);
    const next = sortSummaries((existing ?? []).filter((entry) => entry.id !== id));
    try {
      this.storage.removeItem(docKey);
      if (existing !== null && next.length !== existing.length) {
        this.storage.setItem(MINDMAP_FILES_KEY, JSON.stringify(next));
      }
    } catch (error) {
      this.restoreKey(docKey, previousDoc);
      this.restoreKey(MINDMAP_FILES_KEY, previousIndex);
      throw isQuotaOrStorageError(error);
    }
  }

  async repair(): Promise<MindMapStorageRepairResult> {
    const reconciled = reconcileFallback(this.storage);
    if (!reconciled.indexChanged) {
      return {
        summariesAdded: reconciled.added,
        summariesUpdated: reconciled.updated,
        summariesRemoved: reconciled.removed,
        corrupt: reconciled.corrupt,
        persisted: true,
      };
    }
    try {
      this.storage.setItem(MINDMAP_FILES_KEY, JSON.stringify(reconciled.summaries));
      return {
        summariesAdded: reconciled.added,
        summariesUpdated: reconciled.updated,
        summariesRemoved: reconciled.removed,
        corrupt: reconciled.corrupt,
        persisted: true,
      };
    } catch (error) {
      const warning = isQuotaOrStorageError(error);
      return {
        summariesAdded: reconciled.added,
        summariesUpdated: reconciled.updated,
        summariesRemoved: reconciled.removed,
        corrupt: reconciled.corrupt,
        persisted: false,
        warning,
      };
    }
  }

  close(): void {
    /* nothing to close */
  }
}

// ---------------------------------------------------------------------------
// Legacy fallback migration (v1 / single-map keys -> v2 localStorage keys)
// ---------------------------------------------------------------------------

function hasFallbackDataset(storage: KeyValueStorage): boolean {
  try {
    const rawIndex = storage.getItem(MINDMAP_FILES_KEY);
    if (rawIndex !== null) {
      const parsed = parseFallbackIndex(rawIndex);
      if (parsed && parsed.length > 0) return true;
    }
  } catch {
    // Unreadable storage: avoid layering a migration on top; repair/reads will
    // surface the real error.
    return true;
  }
  // An empty or corrupt index alone does not count as data; documents might
  // still exist (orphans) or older v1/single-map data may need migrating.
  return storageKeys(storage).some((key) => key.startsWith(MINDMAP_FILE_PREFIX));
}

// ---------------------------------------------------------------------------
// Storage facade
// ---------------------------------------------------------------------------

export interface MindMapStorage {
  initialize(): Promise<MindMapStorageInitResult>;
  getInfo(): MindMapStorageInfo;
  now(): string;
  listFiles(): Promise<MindMapFileSummary[]>;
  getFile(id: string): Promise<MindMapFileRecord | null>;
  putFile(record: MindMapFileRecord): Promise<MindMapFileRecord>;
  putFiles(records: MindMapFileRecord[]): Promise<MindMapFileRecord[]>;
  deleteFile(id: string): Promise<void>;
  repair(): Promise<MindMapStorageRepairResult>;
  estimate(): Promise<MindMapStorageEstimate>;
  writePendingJournal(record: MindMapFileRecord, token: string): boolean;
  readPendingJournal(): { record: MindMapFileRecord; token: string } | null;
  /** Pass no argument to drop the journal unconditionally (discard/leave). */
  clearPendingJournal(saved?: { updatedAt: string; token?: string }): void;
  close(): void;
}

class MindMapStorageImpl implements MindMapStorage {
  private readonly options: MindMapStorageOptions;
  private readonly nowFn: () => string;
  private backend: StorageBackend | null = null;
  private backendKind: MindMapStorageBackendKind | null = null;
  private fallbackReason: string | null = null;
  private initResult: MindMapStorageInitResult | null = null;
  private initPromise: Promise<MindMapStorageInitResult> | null = null;
  private warning: MindMapStorageError | null = null;
  private lastEstimate: MindMapStorageEstimate = {};

  constructor(options: MindMapStorageOptions = {}) {
    this.options = options;
    this.nowFn = options.now ?? defaultNow;
  }

  now(): string {
    return this.nowFn();
  }

  private resolveStorage(): KeyValueStorage | null {
    if (this.options.storage !== undefined) return this.options.storage;
    return resolveBrowserStorage();
  }

  private resolveIndexedDb(): IDBFactory | null {
    if (this.options.indexedDB !== undefined) return this.options.indexedDB;
    return resolveBrowserIndexedDb();
  }

  private inject(point: MindMapStorageFaultPoint): Error | null {
    const fault = this.options.faultInjector?.(point);
    return fault ?? null;
  }

  private async recoverPendingJournal(): Promise<boolean> {
    const storage = this.resolveStorage();
    if (!storage) return false;
    let raw: string | null;
    try {
      raw = storage.getItem(MINDMAP_PENDING_KEY);
    } catch {
      return false;
    }
    if (raw === null) return false;
    const parsed = parsePendingJournal(raw);
    if (!parsed) {
      try {
        storage.removeItem(MINDMAP_PENDING_KEY);
      } catch {
        /* ignore */
      }
      return false;
    }
    const backend = this.backend;
    if (!backend) return false;
    try {
      const existing = await backend.getFile(parsed.record.id);
      if (existing && parsed.record.updatedAt < existing.updatedAt) {
        // The stored document is already newer than the unload journal.
        try {
          storage.removeItem(MINDMAP_PENDING_KEY);
        } catch {
          /* ignore */
        }
        return false;
      }
      await backend.putFile(parsed.record);
      try {
        storage.removeItem(MINDMAP_PENDING_KEY);
      } catch {
        /* ignore; a stale journal is harmless and idempotent */
      }
      return true;
    } catch (error) {
      // Keep the journal so the next load can try again; surface a warning.
      this.warning = isQuotaOrStorageError(error);
      return false;
    }
  }

  private async finishInit(
    backend: StorageBackend,
    backendKind: MindMapStorageBackendKind,
    fallbackReason: string | null,
    migrated: MindMapStorageMigrationResult | null,
  ): Promise<MindMapStorageInitResult> {
    this.backend = backend;
    this.backendKind = backendKind;
    this.fallbackReason = fallbackReason;
    this.warning = null;
    const repaired = await backend.repair();
    const repairedWarning: MindMapStorageError | null = repaired.warning ?? null;
    // recoverPendingJournal records its own failure in `this.warning`.
    this.warning = null;
    const recoveredJournal = await this.recoverPendingJournal();
    const journalWarning = this.warning;
    const warning = repairedWarning ?? journalWarning;
    this.warning = warning;
    const result: MindMapStorageInitResult = {
      backend: backendKind,
      fallbackReason,
      migrated,
      repaired,
      recoveredJournal,
      warning,
      journalWarning,
    };
    this.initResult = result;
    return result;
  }

  private async initFallback(fallbackReason: string): Promise<MindMapStorageInitResult> {
    const storage = this.resolveStorage();
    if (!storage) {
      throw new MindMapStorageError('unavailable', 'Browser storage is unavailable.');
    }
    const backend = new LocalStorageBackend({ storage });
    // v2 localStorage keys are the fallback's canonical format, so existing v2
    // data is read in place. Only pre-v2/single-map data needs a copy.
    let migrated: MindMapStorageMigrationResult | null = null;
    if (!hasFallbackDataset(storage)) {
      const legacy = readLegacyRecords(storage, { includeCurrentV2: false });
      if (legacy.records.length > 0) {
        await backend.putFiles(legacy.records);
        removeLegacyKeys(storage, legacy.keysToRemove);
        migrated = {
          from: 'localstorage',
          fileCount: legacy.records.length,
          skippedLegacyKeys: legacy.skippedKeys.length,
          ignoredSingleMap: legacy.ignoredSingleMap,
        };
      } else if (legacy.skippedKeys.length > 0) {
        migrated = {
          from: 'localstorage',
          fileCount: 0,
          skippedLegacyKeys: legacy.skippedKeys.length,
          ignoredSingleMap: false,
        };
      }
    }
    return this.finishInit(backend, 'localstorage', fallbackReason, migrated);
  }

  private async doInitialize(): Promise<MindMapStorageInitResult> {
    const storage = this.resolveStorage();
    const factory = this.resolveIndexedDb();

    let fallbackReason: string | null = null;
    if (!factory) {
      fallbackReason = 'indexeddb-unavailable';
    } else {
      const openFault = this.inject('idb-open');
      if (openFault) {
        fallbackReason = 'indexeddb-open-failed';
      } else {
        let db: IDBDatabase | null = null;
        try {
          db = await openDatabase(factory);
        } catch {
          fallbackReason = 'indexeddb-open-failed';
        }
        if (db) {
          const backend = new IndexedDbBackend({
            db,
            faultInjector: this.options.faultInjector,
          });
          try {
            return await this.initializeIndexedDb(backend, storage);
          } catch (error) {
            try {
              db.close();
            } catch {
              /* ignore */
            }
            throw isQuotaOrStorageError(error);
          }
        }
      }
    }

    return this.initFallback(fallbackReason ?? 'indexeddb-unavailable');
  }

  private async initializeIndexedDb(
    backend: IndexedDbBackend,
    storage: KeyValueStorage | null,
  ): Promise<MindMapStorageInitResult> {
    let migrated: MindMapStorageMigrationResult | null = null;
    const meta = await backend.getMigrationMeta();
    if (!meta) {
      const hasExisting = await backend.hasFiles();
      const legacy = storage
        ? readLegacyRecords(storage, { includeCurrentV2: true })
        : {
            records: [],
            keysToRemove: [],
            skippedKeys: [],
            ignoredSingleMap: false,
          };
      if (!hasExisting && legacy.records.length > 0) {
        const migrationMeta: MigrationMeta = {
          key: MIGRATION_META_KEY,
          done: true,
          at: this.nowFn(),
          source: 'legacy',
          fileCount: legacy.records.length,
        };
        try {
          await backend.importLegacy(legacy.records, migrationMeta);
        } catch {
          // Legacy data is still in localStorage; keep the app usable there
          // instead of failing the load. The migration marker was not written,
          // so IndexedDB can retry on a later load.
          backend.close();
          return this.initFallback('migration-failed');
        }
        if (storage) removeLegacyKeys(storage, legacy.keysToRemove);
        migrated = {
          from: 'localstorage',
          fileCount: legacy.records.length,
          skippedLegacyKeys: legacy.skippedKeys.length,
          ignoredSingleMap: legacy.ignoredSingleMap,
        };
      } else {
        await backend.setMigrationMeta({
          key: MIGRATION_META_KEY,
          done: true,
          at: this.nowFn(),
          source: 'fresh',
          fileCount: 0,
        });
        if (!hasExisting && legacy.skippedKeys.length > 0) {
          migrated = {
            from: 'localstorage',
            fileCount: 0,
            skippedLegacyKeys: legacy.skippedKeys.length,
            ignoredSingleMap: false,
          };
        }
      }
    }
    return this.finishInit(backend, 'indexeddb', null, migrated);
  }

  initialize(): Promise<MindMapStorageInitResult> {
    if (this.initResult) return Promise.resolve(this.initResult);
    if (!this.initPromise) {
      this.initPromise = this.doInitialize()
        .then((result) => {
          this.initResult = result;
          return result;
        })
        .catch((error) => {
          this.initPromise = null;
          throw classifyStorageError(error);
        });
    }
    return this.initPromise;
  }

  private async ensureBackend(): Promise<StorageBackend> {
    await this.initialize();
    if (!this.backend) {
      throw new MindMapStorageError('unavailable', 'Map storage is not available.');
    }
    return this.backend;
  }

  getInfo(): MindMapStorageInfo {
    return {
      backend: this.backendKind,
      fallbackReason: this.fallbackReason,
      initialized: this.initResult !== null,
      warning: this.warning,
      ...this.lastEstimate,
    };
  }

  async listFiles(): Promise<MindMapFileSummary[]> {
    const backend = await this.ensureBackend();
    return sortSummaries(await backend.listSummaries());
  }

  async getFile(id: string): Promise<MindMapFileRecord | null> {
    if (!id) return null;
    const backend = await this.ensureBackend();
    return backend.getFile(id);
  }

  async putFile(record: MindMapFileRecord): Promise<MindMapFileRecord> {
    const backend = await this.ensureBackend();
    const normalized = normalizeMindMapFileRecord(record);
    if (!normalized) {
      throw new MindMapStorageError('corrupt', 'Refusing to save an invalid mind map.');
    }
    await backend.putFile(normalized);
    return normalized;
  }

  async putFiles(records: MindMapFileRecord[]): Promise<MindMapFileRecord[]> {
    const backend = await this.ensureBackend();
    const normalized: MindMapFileRecord[] = [];
    for (const record of records) {
      const next = normalizeMindMapFileRecord(record);
      if (!next) {
        throw new MindMapStorageError('corrupt', 'Refusing to import an invalid mind map.');
      }
      normalized.push(next);
    }
    await backend.putFiles(normalized);
    return normalized;
  }

  async deleteFile(id: string): Promise<void> {
    const backend = await this.ensureBackend();
    await backend.deleteFile(id);
    this.clearPendingJournalForId(id);
  }

  private clearPendingJournalForId(id: string): void {
    const storage = this.resolveStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(MINDMAP_PENDING_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { record?: { id?: unknown } };
      if (parsed?.record?.id === id) storage.removeItem(MINDMAP_PENDING_KEY);
    } catch {
      /* ignore */
    }
  }

  async repair(): Promise<MindMapStorageRepairResult> {
    const backend = await this.ensureBackend();
    const result = await backend.repair();
    if (result.warning) this.warning = result.warning;
    else if (result.persisted) this.warning = null;
    if (this.initResult) {
      this.initResult = { ...this.initResult, repaired: result, warning: this.warning };
    }
    return result;
  }

  async estimate(): Promise<MindMapStorageEstimate> {
    const estimate: MindMapStorageEstimate = {};
    try {
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const raw = await navigator.storage.estimate();
        if (typeof raw.usage === 'number' && Number.isFinite(raw.usage)) {
          estimate.usage = raw.usage;
        }
        if (typeof raw.quota === 'number' && Number.isFinite(raw.quota)) {
          estimate.quota = raw.quota;
        }
      }
      if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
        try {
          estimate.persisted = await navigator.storage.persisted();
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* Storage estimate is optional. */
    }
    this.lastEstimate = estimate;
    return estimate;
  }

  writePendingJournal(record: MindMapFileRecord, token: string): boolean {
    const storage = this.resolveStorage();
    if (!storage) return false;
    const normalized = normalizeMindMapFileRecord(record);
    if (!normalized) return false;
    const payload: PendingJournalPayload = {
      app: PENDING_APP,
      version: 1,
      token,
      record: normalized,
    };
    try {
      storage.setItem(MINDMAP_PENDING_KEY, JSON.stringify(payload));
      return true;
    } catch {
      // Journal is best effort: large maps may not fit in localStorage quota.
      return false;
    }
  }

  readPendingJournal(): { record: MindMapFileRecord; token: string } | null {
    const storage = this.resolveStorage();
    if (!storage) return null;
    try {
      return parsePendingJournal(storage.getItem(MINDMAP_PENDING_KEY));
    } catch {
      return null;
    }
  }

  clearPendingJournal(saved?: { updatedAt: string; token?: string }): void {
    const storage = this.resolveStorage();
    if (!storage) return;
    try {
      const raw = storage.getItem(MINDMAP_PENDING_KEY);
      if (!raw) return;
      if (!saved) {
        storage.removeItem(MINDMAP_PENDING_KEY);
        return;
      }
      const parsed = parsePendingJournal(raw);
      if (!parsed) {
        storage.removeItem(MINDMAP_PENDING_KEY);
        return;
      }
      if (saved.token && parsed.token === saved.token) {
        storage.removeItem(MINDMAP_PENDING_KEY);
        return;
      }
      if (parsed.record.updatedAt < saved.updatedAt) {
        storage.removeItem(MINDMAP_PENDING_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  close(): void {
    this.backend?.close();
    this.backend = null;
    this.backendKind = null;
    this.fallbackReason = null;
    this.initResult = null;
    this.initPromise = null;
    this.warning = null;
    this.lastEstimate = {};
  }
}

export function createMindMapStorage(options: MindMapStorageOptions = {}): MindMapStorage {
  return new MindMapStorageImpl(options);
}

const defaultStorage = createMindMapStorage();

export function getMindMapStorage(): MindMapStorage {
  return defaultStorage;
}

/** Close and reset the shared storage instance; intended for tests only. */
export function resetMindMapStorageForTests(): void {
  defaultStorage.close();
}

// ---------------------------------------------------------------------------
// Module-level API used by the UI
// ---------------------------------------------------------------------------

function normalizeForSave(record: MindMapFileRecord): MindMapFileRecord {
  const normalized = normalizeMindMapFileRecord(record);
  if (!normalized) {
    throw new MindMapStorageError('corrupt', 'Refusing to save an invalid mind map.');
  }
  return normalized;
}

export async function initializeMindMapStorage(): Promise<MindMapStorageInitResult> {
  return defaultStorage.initialize();
}

export function getMindMapStorageInfo(): MindMapStorageInfo {
  return defaultStorage.getInfo();
}

export async function listMindMapFiles(): Promise<MindMapFileSummary[]> {
  return defaultStorage.listFiles();
}

export async function loadMindMapFile(id: string): Promise<MindMapFileRecord | null> {
  return defaultStorage.getFile(id);
}

/** Persist a modified record, updating `updatedAt` atomically with its index. */
export async function saveMindMapFile(record: MindMapFileRecord): Promise<MindMapFileRecord> {
  const storage = defaultStorage;
  await storage.initialize();
  const normalized = normalizeForSave(record);
  const next: MindMapFileRecord = { ...normalized, updatedAt: storage.now() };
  return storage.putFile(next);
}

export async function createMindMapFile(
  nodes?: MindMapNode[],
  name?: string,
  appearance?: MindMapAppearance,
  viewport?: MindMapViewport,
): Promise<MindMapFileRecord> {
  const storage = defaultStorage;
  await storage.initialize();
  const now = storage.now();
  const record = createMindMapFileRecord({
    name,
    autoName: !(name && name.trim()),
    createdAt: now,
    updatedAt: now,
    appearance,
    viewport,
    nodes,
  });
  return storage.putFile(record);
}

export async function createMindMapFileFromDocument(
  document: MindMapDocument,
): Promise<MindMapFileRecord> {
  const firstRoot = document.nodes.find((node) => node.parentId === null);
  const name =
    document.name?.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
    firstRoot?.text.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
    defaultMindMapFileName();
  return createMindMapFile(document.nodes, name, document.appearance, document.viewport);
}

/** Build records for imported documents/backups and persist them atomically. */
export async function importMindMapEntries(
  entries: MindMapImportFile[],
): Promise<MindMapFileSummary[]> {
  if (entries.length === 0) return [];
  const storage = defaultStorage;
  await storage.initialize();
  const now = storage.now();
  const records: MindMapFileRecord[] = entries.map((entry) => {
    const document = entry.document;
    const firstRoot = document.nodes.find((node) => node.parentId === null);
    const name =
      document.name?.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
      firstRoot?.text.trim().slice(0, MINDMAP_MAX_FILE_NAME) ||
      defaultMindMapFileName();
    const createdAt = entry.createdAt ?? now;
    const updatedAt = entry.updatedAt ?? createdAt;
    return createMindMapFileRecord({
      name,
      createdAt,
      updatedAt,
      autoName: entry.autoName ?? false,
      locked: entry.locked ?? false,
      appearance: document.appearance,
      viewport: document.viewport,
      nodes: document.nodes,
    });
  });
  const saved = await storage.putFiles(records);
  return sortSummaries(saved.map(summarizeMindMapFile));
}

export async function deleteMindMapFile(id: string): Promise<void> {
  return defaultStorage.deleteFile(id);
}

export async function renameMindMapFile(
  id: string,
  name: string,
): Promise<MindMapFileSummary | null> {
  const clean = cleanMindMapFileName(name);
  if (!clean) return null;
  const record = await loadMindMapFile(id);
  if (!record) return null;
  const saved = await saveMindMapFile({ ...record, name: clean, autoName: false });
  return summarizeMindMapFile(saved);
}

export async function setMindMapFileLocked(
  id: string,
  locked: boolean,
): Promise<MindMapFileSummary | null> {
  const record = await loadMindMapFile(id);
  if (!record) return null;
  const saved = await saveMindMapFile({ ...record, locked });
  return summarizeMindMapFile(saved);
}

export async function repairMindMapIndex(): Promise<MindMapStorageRepairResult> {
  return defaultStorage.repair();
}

export async function estimateMindMapStorage(): Promise<MindMapStorageEstimate> {
  return defaultStorage.estimate();
}

/** Read the unload journal snapshot, if one is pending recovery. */
export function readMindMapPendingJournal(): {
  record: MindMapFileRecord;
  token: string;
} | null {
  return defaultStorage.readPendingJournal();
}

/**
 * Overlay a pending unload snapshot on freshly loaded records so backups never
 * miss edits whose journal recovery could not be persisted yet.
 */
export function mergePendingJournalRecord(
  records: MindMapFileRecord[],
  pending: { record: MindMapFileRecord } | null,
): MindMapFileRecord[] {
  if (!pending) return records;
  const index = records.findIndex((record) => record.id === pending.record.id);
  if (index < 0) return [...records, pending.record];
  if (pending.record.updatedAt <= records[index].updatedAt) return records;
  const next = [...records];
  next[index] = pending.record;
  return next;
}

/** Write the latest unsaved snapshot synchronously for unload recovery. */
export function writeMindMapPendingJournal(record: MindMapFileRecord, token: string): boolean {
  return defaultStorage.writePendingJournal(record, token);
}

export function clearMindMapPendingJournal(saved?: { updatedAt: string; token?: string }): void {
  defaultStorage.clearPendingJournal(saved);
}
