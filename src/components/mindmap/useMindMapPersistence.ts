import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../lib/i18n';
import {
  classifyStorageError,
  clearMindMapPendingJournal,
  saveMindMapFile,
  writeMindMapPendingJournal,
  type MindMapStorageError,
} from '../../lib/mindmapStorage';
import type {
  MindMapAppearance,
  MindMapFileRecord,
  MindMapNode,
  MindMapViewport,
} from '../../lib/mindmap';

export type MindMapSaveState = 'saved' | 'saving' | 'error';

export interface MindMapPersistenceOptions {
  initialRecord: MindMapFileRecord;
  nodesRef: { current: MindMapNode[] };
  appearanceRef: { current: MindMapAppearance };
  viewportRef: { current: MindMapViewport };
  onSaved: (record: MindMapFileRecord) => void;
  /** Debounce for content edits (same 120 ms cadence as the old autosave). */
  debounceMs?: number;
}

export interface MindMapPersistence {
  fileState: MindMapFileRecord;
  saveState: MindMapSaveState;
  saveError: MindMapStorageError | null;
  retrying: boolean;
  /** Optimistically patch file metadata (name/lock) and persist immediately. */
  updateFile: (patch: Partial<MindMapFileRecord>) => void;
  /** Mark content dirty and schedule a debounced save. */
  requestSave: (options?: { delayMs?: number }) => void;
  /** Cancel the debounce and persist the newest state; resolves to success. */
  flush: () => Promise<boolean>;
  retrySave: () => Promise<boolean>;
  /** Drop pending edits without saving (used by "leave anyway"). */
  discardPending: () => void;
  /** Synchronously write the latest snapshot to the localStorage journal. */
  writeJournal: () => void;
}

interface Snapshot {
  record: MindMapFileRecord;
  token: string;
  revision: number;
}

function deriveTitle(current: MindMapFileRecord, nodes: MindMapNode[]): string {
  const rootRaw = nodes.find((node) => node.parentId === null)?.text.trim() ?? '';
  const rootText = rootRaw
    .replace(/\$[^$]*\$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (current.autoName) {
    return rootText ? rootText.slice(0, 80) : t('Untitled map', '未命名导图');
  }
  return current.name;
}

/**
 * Autosave hook for a single map document.
 *
 * - Debounces edits (120 ms default) and serializes writes so an older save can
 *   never overwrite a newer one.
 * - Tracks saved/saving/error accurately and keeps the failed snapshot dirty
 *   so Retry or a later edit persists the latest state.
 * - Writes a synchronous localStorage journal on hide/unload and clears it only
 *   once the IndexedDB write succeeds, so closing the tab quickly cannot lose
 *   the last keystrokes.
 * - Does not swallow quota/unavailable failures: callers get a classified error
 *   for the backup/retry UI.
 */
export function useMindMapPersistence(options: MindMapPersistenceOptions): MindMapPersistence {
  const { initialRecord, nodesRef, appearanceRef, viewportRef, onSaved } = options;
  const debounceMs = options.debounceMs ?? 120;

  const [fileState, setFileState] = useState<MindMapFileRecord>(initialRecord);
  const [saveState, setSaveState] = useState<MindMapSaveState>('saved');
  const [saveError, setSaveError] = useState<MindMapStorageError | null>(null);
  const [retrying, setRetrying] = useState(false);

  const fileRef = useRef<MindMapFileRecord>(initialRecord);
  const errorRef = useRef<MindMapStorageError | null>(null);
  const changeRevRef = useRef(0);
  const savedRevRef = useRef(0);
  const tokenSeqRef = useRef(0);
  const timerRef = useRef(0);
  const runningRef = useRef<Promise<boolean> | null>(null);
  const mountedRef = useRef(true);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const debounceMsRef = useRef(debounceMs);
  debounceMsRef.current = debounceMs;

  const buildSnapshot = useCallback((): Snapshot => {
    const current = fileRef.current;
    const nodes = nodesRef.current;
    const next: MindMapFileRecord = {
      ...current,
      name: deriveTitle(current, nodes),
      appearance: appearanceRef.current,
      viewport: viewportRef.current,
      nodes,
      nodeCount: nodes.length,
      rootCount: nodes.filter((node) => node.parentId === null).length,
      updatedAt: new Date().toISOString(),
    };
    tokenSeqRef.current += 1;
    return {
      record: next,
      token: `${Date.now().toString(36)}-${tokenSeqRef.current}`,
      revision: changeRevRef.current,
    };
  }, [appearanceRef, nodesRef, viewportRef]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = 0;
    }
  }, []);

  /** Serialized save loop. `mode: 'auto'` saves one snapshot; `'flush'` catches up. */
  const ensureSave = useCallback(
    async (mode: 'auto' | 'flush'): Promise<boolean> => {
      if (timerRef.current) clearTimer();
      if (runningRef.current) {
        const current = runningRef.current;
        const ok = await current;
        if (!ok) return false;
        if (savedRevRef.current === changeRevRef.current && !errorRef.current) return true;
        return ensureSave(mode);
      }
      const run = async (): Promise<boolean> => {
        for (;;) {
          const revision = changeRevRef.current;
          if (savedRevRef.current === revision && !errorRef.current) {
            if (mountedRef.current) setSaveState('saved');
            return true;
          }
          if (mountedRef.current) setSaveState('saving');
          const snapshot = buildSnapshot();
          try {
            const saved = await saveMindMapFile(snapshot.record);
            savedRevRef.current = revision;
            errorRef.current = null;
            fileRef.current = saved;
            if (mountedRef.current) {
              setFileState(saved);
              setSaveError(null);
            }
            onSavedRef.current(saved);
            clearMindMapPendingJournal({
              updatedAt: saved.updatedAt,
              token: snapshot.token,
            });
            if (changeRevRef.current === revision) {
              if (mountedRef.current) setSaveState('saved');
              return true;
            }
            // Newer edits arrived while this write was in flight.
            if (mode === 'auto') {
              if (mountedRef.current) setSaveState('saving');
              return true;
            }
          } catch (error) {
            const classified = classifyStorageError(error);
            errorRef.current = classified;
            if (mountedRef.current) {
              setSaveError(classified);
              setSaveState('error');
            }
            return false;
          }
        }
      };
      const promise = run();
      runningRef.current = promise;
      void promise.finally(() => {
        if (runningRef.current === promise) runningRef.current = null;
      });
      return promise;
    },
    [buildSnapshot, clearTimer],
  );

  const requestSave = useCallback(
    (requestOptions?: { delayMs?: number }) => {
      changeRevRef.current += 1;
      if (mountedRef.current) setSaveState('saving');
      if (timerRef.current) clearTimer();
      const delay = requestOptions?.delayMs ?? debounceMsRef.current;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = 0;
        void ensureSave('auto');
      }, delay);
    },
    [clearTimer, ensureSave],
  );

  const updateFile = useCallback(
    (patch: Partial<MindMapFileRecord>) => {
      const next = { ...fileRef.current, ...patch };
      fileRef.current = next;
      if (mountedRef.current) setFileState(next);
      changeRevRef.current += 1;
      if (mountedRef.current) setSaveState('saving');
      if (timerRef.current) clearTimer();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = 0;
        void ensureSave('auto');
      }, 0);
    },
    [clearTimer, ensureSave],
  );

  const flush = useCallback(async (): Promise<boolean> => {
    if (timerRef.current) clearTimer();
    if (savedRevRef.current === changeRevRef.current && !errorRef.current) return true;
    return ensureSave('flush');
  }, [clearTimer, ensureSave]);

  const retrySave = useCallback(async (): Promise<boolean> => {
    if (mountedRef.current) setRetrying(true);
    try {
      return await ensureSave('flush');
    } finally {
      if (mountedRef.current) setRetrying(false);
    }
  }, [ensureSave]);

  const writeJournal = useCallback(() => {
    if (savedRevRef.current === changeRevRef.current && !errorRef.current) return;
    const snapshot = buildSnapshot();
    writeMindMapPendingJournal(snapshot.record, snapshot.token);
  }, [buildSnapshot]);

  const discardPending = useCallback(() => {
    if (timerRef.current) clearTimer();
    savedRevRef.current = changeRevRef.current;
    errorRef.current = null;
    clearMindMapPendingJournal();
    if (mountedRef.current) {
      setSaveError(null);
      setSaveState('saved');
      setRetrying(false);
    }
  }, [clearTimer]);

  // Flush on hide/unload with a synchronous journal fallback for the tail risk
  // that the async IndexedDB transaction does not finish before teardown.
  useEffect(() => {
    const onHide = () => {
      if (savedRevRef.current === changeRevRef.current && !errorRef.current) return;
      writeJournal();
      void ensureSave('auto');
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onHide();
    };
    window.addEventListener('beforeunload', onHide);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ensureSave, writeJournal]);

  // On unmount (route change / HMR remount) persist any pending edits; the
  // journal covers a navigation that tears the page down before the write ends.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimer();
      if (savedRevRef.current === changeRevRef.current && !errorRef.current) return;
      writeJournal();
      void ensureSave('auto');
    };
  }, [clearTimer, ensureSave, writeJournal]);

  return {
    fileState,
    saveState,
    saveError,
    retrying,
    updateFile,
    requestSave,
    flush,
    retrySave,
    discardPending,
    writeJournal,
  };
}
