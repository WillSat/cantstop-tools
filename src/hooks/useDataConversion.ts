import { useEffect, useRef, useState } from 'react';
import { convertData, type DataConversion, type DataMessage } from '../lib/dataFormats';

// Keep small conversions synchronous and avoid starting a worker on every short paste.
const WORKER_THRESHOLD = 64 * 1024;

export function useDataConversion() {
  const [result, setResult] = useState<DataConversion | null>(null);
  const [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null);
  const revision = useRef(0);

  function invalidate() {
    revision.current++;
    worker.current?.terminate();
    worker.current = null;
  }

  useEffect(() => invalidate, []);

  function clearResult(error?: DataMessage) {
    invalidate();
    setBusy(false);
    setResult(error ? { ok: false, error } : null);
  }

  function convert(...args: Parameters<typeof convertData>) {
    clearResult();
    const [input] = args;
    if (!input.trim()) return;
    if (input.length < WORKER_THRESHOLD || typeof Worker === 'undefined') {
      setResult(convertData(...args));
      return;
    }

    const fail = () => {
      // The route may be cached offline before its separate worker was used.
      if (!navigator.onLine) {
        clearResult();
        setResult(convertData(...args));
        return;
      }
      clearResult({
        en: 'Could not process this input. Retry or use a smaller file.',
        zh: '无法处理这些数据，请重试或使用较小的文件。',
      });
    };
    try {
      const task = new Worker(new URL('../workers/data.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.current = task;
      setBusy(true);
      task.onmessage = ({ data }: MessageEvent<DataConversion>) => {
        if (worker.current !== task) return;
        clearResult();
        setResult(data);
      };
      task.onerror = task.onmessageerror = () => {
        if (worker.current === task) fail();
      };
      task.postMessage(args);
    } catch {
      fail();
    }
  }

  return { result, busy, clearResult, convert, revision };
}
