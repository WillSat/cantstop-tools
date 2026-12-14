import { getLanguage, t } from '../i18n';
import { ConversionCancelledError, isConversionCancelled } from './errors';

import type {
  ConversionOptions,
  ConversionStage,
  ConvertPayload,
  ProbePayload,
  WorkerRequest,
  WorkerResponse,
} from './protocol';

export { ConversionCancelledError, isConversionCancelled };

interface Task {
  request: WorkerRequest;
  priority: 'high' | 'low';
  onStage?: (stage: ConversionStage) => void;
  resolve: (value: ProbePayload | ConvertPayload) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  abortListener?: () => void;
  settled: boolean;
}

interface Slot {
  worker: Worker;
  task: Task | null;
}

const MAX_WORKERS = 3;

function workerCount(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
  if (!cores || cores < 4) return 1;
  if (cores < 8) return 2;
  return MAX_WORKERS;
}

function createDefaultWorker(): Worker {
  return new Worker(new URL('./converter.worker.ts', import.meta.url), {
    type: 'module',
    name: 'cantstop-codec',
  });
}

export type WorkerFactory = () => Worker;

/**
 * Pool of image-codec workers.
 *
 * Probes run at low priority (used for thumbnails) while conversions run at
 * high priority. Conversions can be cancelled selectively via an AbortSignal or
 * all at once with `cancelConversions()`: queued conversions are dropped and
 * workers running a conversion are recycled, which rejects only the conversion
 * task while probes keep running and the pool stays usable for later runs.
 */
export class CodecClient {
  private slots: Slot[] = [];
  private queue: Task[] = [];
  private started = false;
  private disposed = false;
  private id = 0;

  constructor(private readonly createWorker: WorkerFactory = createDefaultWorker) {}

  get concurrency(): number {
    this.ensureStarted();
    return Math.max(1, this.slots.length);
  }

  private ensureStarted() {
    if (this.started || this.disposed) return;
    this.started = true;
    const count = workerCount();
    for (let index = 0; index < count; index += 1) {
      this.slots.push({ worker: this.spawnWorker(), task: null });
    }
  }

  private spawnWorker(): Worker {
    const worker = this.createWorker();
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const slot = this.slots.find((candidate) => candidate.worker === worker);
      if (slot) this.handleMessage(slot, event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.handleWorkerFailure(
        worker,
        t(
          'The image processor stopped unexpectedly. Please try again.',
          '图片处理进程意外退出，请重试。',
        ),
      );
    };
    worker.onmessageerror = () => {
      this.handleWorkerFailure(
        worker,
        t(
          'Lost contact with the image processor. Please try again.',
          '图片处理进程通信失败，请重试。',
        ),
      );
    };
    return worker;
  }

  private settleTask(task: Task) {
    task.settled = true;
    if (task.signal && task.abortListener) {
      task.signal.removeEventListener('abort', task.abortListener);
    }
    task.abortListener = undefined;
  }

  private resolveTask(task: Task, value: ProbePayload | ConvertPayload) {
    if (task.settled) return;
    this.settleTask(task);
    task.resolve(value);
  }

  private rejectTask(task: Task, error: Error) {
    if (task.settled) return;
    this.settleTask(task);
    task.reject(error);
  }

  private handleMessage(slot: Slot, message: WorkerResponse) {
    const task = slot.task;
    if (!task || message.id !== task.request.id) return;

    if (message.kind === 'stage') {
      task.onStage?.(message.stage);
      return;
    }

    slot.task = null;
    if (message.kind === 'error') {
      this.rejectTask(task, new Error(message.message));
    } else if (message.kind === 'probe-result') {
      this.resolveTask(task, {
        width: message.width,
        height: message.height,
        thumbnail: message.thumbnail,
      });
    } else {
      this.resolveTask(task, {
        buffer: message.buffer,
        mimeType: message.mimeType,
        width: message.width,
        height: message.height,
        thumbnail: message.thumbnail,
      });
    }
    this.pump();
  }

  private handleWorkerFailure(worker: Worker, message: string) {
    const index = this.slots.findIndex((candidate) => candidate.worker === worker);
    if (index === -1) return;
    const slot = this.slots[index];
    const task = slot.task;
    slot.task = null;
    worker.terminate();
    if (!this.disposed) {
      this.slots[index] = { worker: this.spawnWorker(), task: null };
    }
    if (task) this.rejectTask(task, new Error(message));
    this.pump();
  }

  private pump() {
    if (this.disposed) return;
    for (const slot of this.slots) {
      if (slot.task) continue;
      const task = this.queue.shift();
      if (!task) return;
      slot.task = task;
      try {
        slot.worker.postMessage(task.request);
      } catch (error) {
        slot.task = null;
        this.rejectTask(task, error instanceof Error ? error : new Error(String(error)));
      }
    }
  }

  /**
   * Removes tasks matching `match` from the queue and recycles the workers
   * running them. Each cancelled task is rejected with ConversionCancelledError.
   */
  private cancelWhere(match: (task: Task) => boolean): number {
    let cancelled = 0;
    const error = new ConversionCancelledError();

    this.queue = this.queue.filter((task) => {
      if (!match(task)) return true;
      this.rejectTask(task, error);
      cancelled += 1;
      return false;
    });

    this.slots.forEach((slot, index) => {
      const task = slot.task;
      if (!task || !match(task)) return;
      slot.task = null;
      slot.worker.terminate();
      this.rejectTask(task, error);
      cancelled += 1;
      if (!this.disposed) {
        this.slots[index] = { worker: this.spawnWorker(), task: null };
      }
    });

    this.pump();
    return cancelled;
  }

  /**
   * Cancels every queued and in-flight conversion. Probes are left untouched
   * and workers are replaced so the pool can accept new work immediately.
   * Returns the number of tasks that were cancelled.
   */
  cancelConversions(): number {
    return this.cancelWhere((task) => task.request.kind === 'convert');
  }

  private enqueue<T extends ProbePayload | ConvertPayload>(
    request: WorkerRequest,
    priority: Task['priority'],
    onStage?: (stage: ConversionStage) => void,
    signal?: AbortSignal,
  ): Promise<T> {
    if (this.disposed) {
      return Promise.reject(
        new Error(t('The image processor has been shut down.', '处理进程已关闭')),
      );
    }
    if (signal?.aborted) {
      return Promise.reject(new ConversionCancelledError());
    }
    this.ensureStarted();
    return new Promise<T>((resolve, reject) => {
      const task: Task = {
        request,
        priority,
        onStage,
        resolve: resolve as (value: ProbePayload | ConvertPayload) => void,
        reject,
        signal,
        settled: false,
      };
      if (signal) {
        const abortListener = () => {
          this.cancelWhere((candidate) => candidate === task);
        };
        task.abortListener = abortListener;
        signal.addEventListener('abort', abortListener, { once: true });
      }
      if (priority === 'high') {
        let lastHigh = -1;
        for (let index = 0; index < this.queue.length; index += 1) {
          if (this.queue[index].priority === 'high') lastHigh = index;
        }
        this.queue.splice(lastHigh + 1, 0, task);
      } else {
        this.queue.push(task);
      }
      this.pump();
    });
  }

  probe(file: File): Promise<ProbePayload> {
    this.id += 1;
    return this.enqueue<ProbePayload>(
      { id: this.id, kind: 'probe', file, language: getLanguage() },
      'low',
    );
  }

  convert(
    file: File,
    options: ConversionOptions,
    onStage?: (stage: ConversionStage) => void,
    signal?: AbortSignal,
  ): Promise<ConvertPayload> {
    this.id += 1;
    return this.enqueue<ConvertPayload>(
      { id: this.id, kind: 'convert', file, options, language: getLanguage() },
      'high',
      onStage,
      signal,
    );
  }

  dispose() {
    this.disposed = true;
    const shutdown = new Error(t('The image processor has been shut down.', '处理进程已关闭'));
    for (const slot of this.slots) {
      slot.worker.terminate();
      if (slot.task) this.rejectTask(slot.task, shutdown);
      slot.task = null;
    }
    for (const task of this.queue) this.rejectTask(task, shutdown);
    this.queue = [];
    this.slots = [];
  }
}

let client: CodecClient | null = null;

export function getCodecClient(): CodecClient {
  if (!client) client = new CodecClient();
  return client;
}
