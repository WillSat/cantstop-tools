// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ConversionCancelledError } from './errors';
import { runConversionQueue, type QueueTarget } from './queue';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function target(id: string): QueueTarget {
  return { id };
}

function collector() {
  const started: string[] = [];
  const done: Array<[string, string]> = [];
  const errors: Array<[string, unknown]> = [];
  const cancelled: string[] = [];
  const progress: Array<{ total: number; done: number }> = [];
  return { started, done, errors, cancelled, progress };
}

async function flush(times = 6) {
  for (let index = 0; index < times; index += 1) await Promise.resolve();
}

describe('runConversionQueue', () => {
  it('limits concurrency, dispatches the next target as one finishes, and reports progress', async () => {
    const targets = [target('a'), target('b'), target('c')];
    const events = collector();
    const jobs = new Map<string, Deferred<string>>();
    const controller = new AbortController();

    const run = runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: (item, signal) => {
          const job = deferred<string>();
          jobs.set(item.id, job);
          signal.addEventListener('abort', () => job.reject(new ConversionCancelledError()), {
            once: true,
          });
          return job.promise;
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 2, signal: controller.signal },
    );

    await flush();
    expect(events.started).toEqual(['a', 'b']);

    jobs.get('a')!.resolve('A');
    await flush();
    expect(events.started).toEqual(['a', 'b', 'c']);
    expect(events.done).toEqual([['a', 'A']]);
    expect(events.progress).toEqual([{ total: 3, done: 1 }]);

    jobs.get('b')!.resolve('B');
    jobs.get('c')!.resolve('C');
    const summary = await run;
    expect(summary).toEqual({ total: 3, completed: 3, failed: 0, cancelled: 0 });
    expect(events.done).toEqual([
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
    ]);
    expect(events.cancelled).toEqual([]);
    expect(events.errors).toEqual([]);
    expect(events.progress.at(-1)).toEqual({ total: 3, done: 3 });
  });

  it('stops dispatching on abort and resets in-flight and pending targets via onCancelled', async () => {
    const targets = [target('a'), target('b'), target('c'), target('d')];
    const events = collector();
    const jobs = new Map<string, Deferred<string>>();
    const controller = new AbortController();

    const run = runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: (item, signal) => {
          const job = deferred<string>();
          jobs.set(item.id, job);
          signal.addEventListener('abort', () => job.reject(new ConversionCancelledError()), {
            once: true,
          });
          return job.promise;
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 2, signal: controller.signal },
    );

    await flush();
    expect(events.started).toEqual(['a', 'b']);

    controller.abort();
    const summary = await run;

    expect(summary).toEqual({ total: 4, completed: 0, failed: 0, cancelled: 4 });
    // No new target was started after Stop.
    expect(events.started).toEqual(['a', 'b']);
    expect(events.done).toEqual([]);
    expect(events.errors).toEqual([]);
    expect(new Set(events.cancelled)).toEqual(new Set(['a', 'b', 'c', 'd']));
    expect(events.cancelled).toHaveLength(4);
    expect(events.progress).toEqual([]);
  });

  it('keeps an already-finished result and never counts cancellations as failures', async () => {
    const targets = [target('a'), target('b'), target('c')];
    const events = collector();
    const jobs = new Map<string, Deferred<string>>();
    const controller = new AbortController();

    const run = runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: (item, signal) => {
          const job = deferred<string>();
          jobs.set(item.id, job);
          signal.addEventListener('abort', () => job.reject(new ConversionCancelledError()), {
            once: true,
          });
          return job.promise;
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 2, signal: controller.signal },
    );

    await flush();
    jobs.get('a')!.resolve('A');
    await flush();
    expect(events.started).toEqual(['a', 'b', 'c']);

    controller.abort();
    const summary = await run;

    expect(summary).toEqual({ total: 3, completed: 1, failed: 0, cancelled: 2 });
    expect(events.done).toEqual([['a', 'A']]);
    expect(events.errors).toEqual([]);
    expect(new Set(events.cancelled)).toEqual(new Set(['b', 'c']));
    expect(events.progress).toEqual([{ total: 3, done: 1 }]);
  });

  it('treats a generic worker error during abort as cancelled rather than failed', async () => {
    const targets = [target('a'), target('b')];
    const events = collector();
    const jobs = new Map<string, Deferred<string>>();
    const controller = new AbortController();

    const run = runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: (item, signal) => {
          const job = deferred<string>();
          jobs.set(item.id, job);
          signal.addEventListener('abort', () => job.reject(new Error('worker terminated')), {
            once: true,
          });
          return job.promise;
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 2, signal: controller.signal },
    );

    await flush();
    controller.abort();
    const summary = await run;

    expect(summary).toEqual({ total: 2, completed: 0, failed: 0, cancelled: 2 });
    expect(events.errors).toEqual([]);
    expect(new Set(events.cancelled)).toEqual(new Set(['a', 'b']));
  });

  it('reports real failures without blocking the rest of the queue', async () => {
    const targets = [target('a'), target('b')];
    const events = collector();

    const summary = await runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: async (item) => {
          if (item.id === 'a') throw new Error('decode failed');
          return 'B';
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 1 },
    );

    expect(summary).toEqual({ total: 2, completed: 1, failed: 1, cancelled: 0 });
    expect(events.errors.map(([id]) => id)).toEqual(['a']);
    expect(events.done).toEqual([['b', 'B']]);
    expect(events.progress).toEqual([
      { total: 2, done: 1 },
      { total: 2, done: 2 },
    ]);
  });

  it('starts nothing and cancels every target when the signal is already aborted', async () => {
    const targets = [target('a'), target('b')];
    const events = collector();
    const controller = new AbortController();
    controller.abort();

    const summary = await runConversionQueue<QueueTarget, string>(
      targets,
      {
        convert: async () => {
          throw new Error('should not be called');
        },
        onStart: (item) => events.started.push(item.id),
        onDone: (item, result) => events.done.push([item.id, result]),
        onError: (item, error) => events.errors.push([item.id, error]),
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 2, signal: controller.signal },
    );

    expect(events.started).toEqual([]);
    expect(new Set(events.cancelled)).toEqual(new Set(['a', 'b']));
    expect(summary).toEqual({ total: 2, completed: 0, failed: 0, cancelled: 2 });
  });

  it('returns an empty summary for no targets', async () => {
    const events = collector();
    const summary = await runConversionQueue<QueueTarget, string>(
      [],
      {
        convert: async () => 'x',
        onStart: (item) => events.started.push(item.id),
        onDone: () => undefined,
        onError: () => undefined,
        onCancelled: (item) => events.cancelled.push(item.id),
        onProgress: (value) => events.progress.push(value),
      },
      { concurrency: 3 },
    );
    expect(summary).toEqual({ total: 0, completed: 0, failed: 0, cancelled: 0 });
    expect(events.started).toEqual([]);
  });
});
