import { useEffect, useRef, useState } from 'react';
import {
  WORKER_TIMEOUT_MS,
  type RegexState,
  type RegexWorkerResponse,
} from '../lib/regex';

const EMPTY_STATE: RegexState = {
  status: 'idle',
  matches: [],
  truncated: false,
  durationMs: 0,
  error: null,
};

export function useRegexWorker(pattern: string, flags: string, text: string): RegexState {
  const [state, setState] = useState<RegexState>(EMPTY_STATE);
  const requestId = useRef(0);

  useEffect(() => {
    if (!pattern) {
      setState(EMPTY_STATE);
      return;
    }

    setState({ ...EMPTY_STATE, status: 'running' });
    const currentId = ++requestId.current;

    let worker: Worker | null = null;
    let timeoutId: number | null = null;
    let settled = false;

    const debounceId = window.setTimeout(() => {
      try {
        worker = new Worker(new URL('../workers/regex.worker.ts', import.meta.url), {
          type: 'module',
        });
      } catch {
        settled = true;
        // Language-agnostic error code: the results panel translates it.
        setState({
          ...EMPTY_STATE,
          status: 'error',
          error: { code: 'worker-unavailable', detail: null },
        });
        return;
      }

      timeoutId = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        worker?.terminate();
        worker = null;
        setState({ ...EMPTY_STATE, status: 'timeout' });
      }, WORKER_TIMEOUT_MS);

      worker.onmessage = (event: MessageEvent<RegexWorkerResponse>) => {
        if (settled || event.data.id !== requestId.current) return;
        settled = true;
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        worker?.terminate();
        worker = null;

        const response = event.data;
        if (response.ok) {
          setState({
            status: 'done',
            matches: response.matches,
            truncated: response.truncated,
            durationMs: response.durationMs,
            error: null,
          });
        } else {
          setState({
            ...EMPTY_STATE,
            status: 'error',
            durationMs: response.durationMs,
            error: response.error,
          });
        }
      };

      worker.onerror = () => {
        if (settled) return;
        settled = true;
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
          timeoutId = null;
        }
        worker?.terminate();
        worker = null;
        setState({
          ...EMPTY_STATE,
          status: 'error',
          error: { code: 'worker-failed', detail: null },
        });
      };

      worker.postMessage({ id: currentId, pattern, flags, text });
    }, 240);

    return () => {
      window.clearTimeout(debounceId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      worker?.terminate();
    };
  }, [pattern, flags, text]);

  return state;
}
