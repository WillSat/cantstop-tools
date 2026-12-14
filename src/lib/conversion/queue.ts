import { isConversionCancelled } from './errors';

export interface QueueTarget {
  id: string;
}

export interface QueueCallbacks<T extends QueueTarget, R> {
  /** Start one conversion. Implementations must reject with a cancelled error when `signal` aborts. */
  convert: (target: T, signal: AbortSignal) => Promise<R>;
  onStart: (target: T) => void;
  onDone: (target: T, result: R) => void;
  onError: (target: T, error: unknown) => void;
  /** Called for every target that did not finish because the run was cancelled. */
  onCancelled: (target: T) => void;
  onProgress: (progress: { total: number; done: number }) => void;
}

export interface QueueRunOptions {
  concurrency: number;
  signal?: AbortSignal;
}

export interface QueueRunSummary {
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
}

type TargetState = 'pending' | 'active' | 'done' | 'error' | 'cancelled';

/**
 * Runs conversion targets with bounded concurrency and immediate cancellation.
 *
 * Once the signal aborts:
 * - no further targets are started,
 * - in-flight conversions are expected to reject (or resolve) shortly,
 * - targets that never finished are reported through `onCancelled`,
 * - a target that already succeeded stays done; cancellations never count as failures.
 */
export async function runConversionQueue<T extends QueueTarget, R>(
  targets: T[],
  callbacks: QueueCallbacks<T, R>,
  options: QueueRunOptions,
): Promise<QueueRunSummary> {
  const total = targets.length;
  const summary: QueueRunSummary = { total, completed: 0, failed: 0, cancelled: 0 };
  if (total === 0) return summary;

  const signal = options.signal;
  const stopped = () => Boolean(signal?.aborted);
  const states: TargetState[] = targets.map(() => 'pending');
  let cursor = 0;
  let settled = 0;

  const reportProgress = () => callbacks.onProgress({ total, done: settled });

  const markCancelled = (index: number) => {
    const state = states[index];
    if (state === 'done' || state === 'error' || state === 'cancelled') return;
    states[index] = 'cancelled';
    summary.cancelled += 1;
    callbacks.onCancelled(targets[index]);
  };

  const lane = async () => {
    while (!stopped()) {
      const index = cursor;
      if (index >= total) return;
      cursor += 1;
      const target = targets[index];
      states[index] = 'active';
      callbacks.onStart(target);
      let result: R;
      try {
        // The signal is always defined so implementations can wire it through
        // even if no caller-level controller was passed.
        result = await callbacks.convert(target, signal ?? new AbortController().signal);
      } catch (error) {
        if (isConversionCancelled(error) || stopped()) {
          markCancelled(index);
        } else {
          states[index] = 'error';
          summary.failed += 1;
          settled += 1;
          callbacks.onError(target, error);
          reportProgress();
        }
        continue;
      }
      states[index] = 'done';
      summary.completed += 1;
      settled += 1;
      callbacks.onDone(target, result);
      reportProgress();
    }
  };

  const lanes = Math.max(1, Math.min(Math.floor(options.concurrency) || 1, total));
  await Promise.all(Array.from({ length: lanes }, () => lane()));

  if (stopped()) {
    for (let index = 0; index < total; index += 1) {
      if (states[index] === 'pending' || states[index] === 'active') markCancelled(index);
    }
  }

  return summary;
}
