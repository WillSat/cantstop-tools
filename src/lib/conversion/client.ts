import { getLanguage, t } from '../i18n';

import type {
  ConversionOptions,
  ConversionStage,
  ConvertPayload,
  ProbePayload,
  WorkerRequest,
  WorkerResponse,
} from './protocol';

interface Task {
  request: WorkerRequest;
  priority: 'high' | 'low';
  onStage?: (stage: ConversionStage) => void;
  resolve: (value: ProbePayload | ConvertPayload) => void;
  reject: (error: Error) => void;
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

class CodecClient {
  private slots: Slot[] = [];
  private queue: Task[] = [];
  private started = false;
  private disposed = false;
  private id = 0;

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
    const worker = new Worker(new URL('./converter.worker.ts', import.meta.url), {
      type: 'module',
      name: 'cantstop-codec',
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const slot = this.slots.find((candidate) => candidate.worker === worker);
      if (slot) this.handleMessage(slot, event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.handleWorkerFailure(
        worker,
        t('The image processor stopped unexpectedly. Please try again.', '图片处理进程意外退出，请重试。'),
      );
    };
    worker.onmessageerror = () => {
      this.handleWorkerFailure(
        worker,
        t('Lost contact with the image processor. Please try again.', '图片处理进程通信失败，请重试。'),
      );
    };
    return worker;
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
      task.reject(new Error(message.message));
    } else if (message.kind === 'probe-result') {
      task.resolve({ width: message.width, height: message.height, thumbnail: message.thumbnail });
    } else {
      task.resolve({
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
    if (task) task.reject(new Error(message));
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
        task.reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }

  private enqueue<T extends ProbePayload | ConvertPayload>(
    request: WorkerRequest,
    priority: Task['priority'],
    onStage?: (stage: ConversionStage) => void,
  ): Promise<T> {
    if (this.disposed) {
      return Promise.reject(
        new Error(t('The image processor has been shut down.', '处理进程已关闭')),
      );
    }
    this.ensureStarted();
    return new Promise<T>((resolve, reject) => {
      const task: Task = {
        request,
        priority,
        onStage,
        resolve: resolve as (value: ProbePayload | ConvertPayload) => void,
        reject,
      };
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
    return this.enqueue<ProbePayload>({ id: this.id, kind: 'probe', file, language: getLanguage() }, 'low');
  }

  convert(
    file: File,
    options: ConversionOptions,
    onStage?: (stage: ConversionStage) => void,
  ): Promise<ConvertPayload> {
    this.id += 1;
    return this.enqueue<ConvertPayload>(
      { id: this.id, kind: 'convert', file, options, language: getLanguage() },
      'high',
      onStage,
    );
  }

  dispose() {
    this.disposed = true;
    for (const slot of this.slots) {
      slot.worker.terminate();
      slot.task?.reject(new Error(t('The image processor has been shut down.', '处理进程已关闭')));
      slot.task = null;
    }
    this.queue.forEach((task) =>
      task.reject(new Error(t('The image processor has been shut down.', '处理进程已关闭'))),
    );
    this.queue = [];
    this.slots = [];
  }
}

let client: CodecClient | null = null;

export function getCodecClient(): CodecClient {
  if (!client) client = new CodecClient();
  return client;
}
