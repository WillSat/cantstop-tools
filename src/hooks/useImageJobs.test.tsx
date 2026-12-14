// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConversionCancelledError } from '../lib/conversion/errors';
import type { ConvertPayload } from '../lib/conversion/protocol';
import { useImageJobs } from './useImageJobs';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface DeferredConversion {
  file: File;
  resolve: (value: ConvertPayload) => void;
  reject: (error: unknown) => void;
}

const harness = vi.hoisted(() => ({
  client: null as null | {
    concurrency: number;
    cancelCalls: number;
    convertCalls: number;
    pending: Map<number, DeferredConversion>;
    probe: (file: File) => Promise<{ width: number; height: number; thumbnail: string | null }>;
    convert: (
      file: File,
      options: unknown,
      onStage?: (stage: 'decoding' | 'encoding') => void,
      signal?: AbortSignal,
    ) => Promise<ConvertPayload>;
    cancelConversions: () => number;
  },
  toasts: [] as Array<{ message: string; tone?: string }>,
}));

vi.mock('../components/ui/Toast', () => ({
  useToast: () => ({
    push: (message: string, tone?: string) => {
      harness.toasts.push({ message, tone });
    },
  }),
}));

vi.mock('../lib/conversion/client', () => ({
  getCodecClient: () => harness.client,
}));

function createFakeClient() {
  let sequence = 0;
  const pending = new Map<number, DeferredConversion>();
  const client = {
    concurrency: 2,
    cancelCalls: 0,
    convertCalls: 0,
    pending,
    probe: async () => ({ width: 200, height: 150, thumbnail: null }),
    convert: (
      file: File,
      _options: unknown,
      onStage?: (stage: 'decoding' | 'encoding') => void,
      signal?: AbortSignal,
    ) => {
      client.convertCalls += 1;
      sequence += 1;
      const id = sequence;
      onStage?.('decoding');
      return new Promise<ConvertPayload>((resolve, reject) => {
        pending.set(id, { file, resolve, reject });
        signal?.addEventListener(
          'abort',
          () => {
            if (!pending.has(id)) return;
            pending.delete(id);
            reject(new ConversionCancelledError());
          },
          { once: true },
        );
      });
    },
    cancelConversions: () => {
      client.cancelCalls += 1;
      const count = pending.size;
      for (const [id, task] of [...pending.entries()]) {
        pending.delete(id);
        task.reject(new ConversionCancelledError());
      }
      return count;
    },
  };
  return client;
}

function payloadFor(): ConvertPayload {
  return {
    buffer: new ArrayBuffer(16),
    mimeType: 'image/png',
    width: 120,
    height: 90,
    thumbnail: null,
  };
}

function imageFile(name: string): File {
  return new File([new Uint8Array([1, 2, 3, 4])], name, {
    type: 'image/png',
    lastModified: 1700000000000,
  });
}

async function settleProbes(result: { current: ReturnType<typeof useImageJobs> }) {
  await waitFor(() => {
    expect(result.current.jobs).toHaveLength(4);
    expect(result.current.jobs.every((job) => job.status === 'ready')).toBe(true);
  });
}

beforeEach(() => {
  harness.client = createFakeClient();
  harness.toasts = [];
  Object.defineProperty(URL, 'createObjectURL', {
    value: vi.fn(() => 'blob:mock-result'),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: vi.fn(),
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useImageJobs Stop / cancel behaviour', () => {
  it('stops immediately: no new jobs dispatched, queued reset to ready, no false errors, accurate toast, and a retry works', async () => {
    const { result } = renderHook(() => useImageJobs());
    const client = harness.client!;
    const files = [imageFile('a.png'), imageFile('b.png'), imageFile('c.png'), imageFile('d.png')];

    act(() => {
      result.current.addFiles(files);
    });
    await settleProbes(result);

    // Stop before any conversion is a no-op.
    act(() => {
      result.current.cancelConversion();
    });
    expect(client.cancelCalls).toBe(0);

    act(() => {
      void result.current.convertAll();
    });
    await waitFor(() => expect(client.convertCalls).toBe(2));
    expect(result.current.isConverting).toBe(true);
    expect(result.current.jobs.map((job) => job.status)).toEqual([
      'converting',
      'converting',
      'queued',
      'queued',
    ]);

    // Complete the first image; the next queued image starts on that lane.
    const first = [...client.pending.entries()][0]!;
    act(() => {
      client.pending.delete(first[0]);
      first[1].resolve(payloadFor());
    });
    await waitFor(() => expect(client.convertCalls).toBe(3));
    expect(result.current.runProgress).toEqual({ total: 4, done: 1 });
    expect(result.current.stats.doneCount).toBe(1);

    // Press Stop while two conversions are in flight and one is still queued.
    act(() => {
      result.current.cancelConversion();
    });
    await waitFor(() => expect(result.current.isConverting).toBe(false));

    // No further job was dispatched after Stop (d never started).
    expect(client.convertCalls).toBe(3);
    expect(client.cancelCalls).toBe(1);

    const statuses = result.current.jobs.map((job) => job.status);
    expect(statuses).toEqual(['done', 'ready', 'ready', 'ready']);
    expect(result.current.jobs.some((job) => job.status === 'error')).toBe(false);
    expect(result.current.jobs.filter((job) => job.result)).toHaveLength(1);
    expect(result.current.jobs[0].result?.format).toBe('png');
    expect(result.current.runProgress).toEqual({ total: 0, done: 0 });
    expect(result.current.overallProgress).toBe(0);
    expect(result.current.lastRun).toMatchObject({
      total: 4,
      completed: 1,
      failed: 0,
      cancelled: 3,
    });

    const stopToast = harness.toasts.find((toast) => toast.message.includes('Conversion stopped'));
    expect(stopToast?.message).toBe('Conversion stopped · 1 done · 3 ready to retry');
    expect(harness.toasts.some((toast) => toast.tone === 'error')).toBe(false);

    // Retrying converts the three ready jobs (the finished one is kept).
    act(() => {
      void result.current.convertAll();
    });
    await waitFor(() => expect(client.pending.size).toBe(2));
    expect(client.convertCalls).toBe(5);
    expect(result.current.jobs.map((job) => job.status)).toEqual([
      'done',
      'converting',
      'converting',
      'queued',
    ]);

    // Finish one lane so the last queued job starts.
    const next = [...client.pending.entries()][0]!;
    act(() => {
      client.pending.delete(next[0]);
      next[1].resolve(payloadFor());
    });
    await waitFor(() => expect(client.pending.size).toBe(2));
    expect(client.convertCalls).toBe(6);

    for (const [id, task] of [...client.pending.entries()]) {
      act(() => {
        client.pending.delete(id);
        task.resolve(payloadFor());
      });
    }
    await waitFor(() => expect(result.current.isConverting).toBe(false));
    expect(result.current.jobs.map((job) => job.status)).toEqual(['done', 'done', 'done', 'done']);
    expect(result.current.stats.doneCount).toBe(4);
    expect(result.current.lastRun).toMatchObject({
      total: 3,
      completed: 3,
      failed: 0,
      cancelled: 0,
    });
  });

  it('keeps genuine failures as error rows and does not cancel them', async () => {
    const { result } = renderHook(() => useImageJobs());
    const client = harness.client!;

    act(() => {
      result.current.addFiles([imageFile('bad.png'), imageFile('good.png')]);
    });
    await waitFor(() => {
      expect(result.current.jobs).toHaveLength(2);
      expect(result.current.jobs.every((job) => job.status === 'ready')).toBe(true);
    });

    act(() => {
      void result.current.convertAll();
    });
    await waitFor(() => expect(client.pending.size).toBe(2));

    const tasks = [...client.pending.entries()];
    act(() => {
      client.pending.delete(tasks[0][0]);
      tasks[0][1].reject(new Error('cannot decode'));
      client.pending.delete(tasks[1][0]);
      tasks[1][1].resolve(payloadFor());
    });
    await waitFor(() => expect(result.current.isConverting).toBe(false));

    const statuses = result.current.jobs.map((job) => job.status);
    expect(statuses).toEqual(['error', 'done']);
    expect(result.current.jobs[0].error).toBe('cannot decode');
    expect(result.current.lastRun).toMatchObject({
      total: 2,
      completed: 1,
      failed: 1,
      cancelled: 0,
    });
    expect(client.cancelCalls).toBe(0);
    expect(harness.toasts.some((toast) => toast.tone === 'error')).toBe(true);
    expect(harness.toasts.some((toast) => toast.message.includes('Conversion stopped'))).toBe(
      false,
    );
  });
});
