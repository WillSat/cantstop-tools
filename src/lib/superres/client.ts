import { getLanguage, t } from '../i18n';
import type { SuperResolutionModelId } from './models';
import type {
  SuperResolutionStage,
  SuperResolutionWorkerRequest,
  SuperResolutionWorkerResponse,
} from './protocol';

export interface ProbeResult {
  width: number;
  height: number;
  thumbnail: string | null;
}

export interface UpscaleResult {
  blob: Blob;
  width: number;
  height: number;
}

export type SuperResolutionEvent =
  | {
      kind: 'stage';
      stage: SuperResolutionStage;
      tileDone?: number;
      tileTotal?: number;
    }
  | {
      kind: 'progress';
      stage: 'process';
      done: number;
      total: number;
    };

export class SuperResolutionCancelledError extends Error {
  constructor() {
    super('cancelled');
    this.name = 'AbortError';
  }
}

interface PendingTask {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  onEvent?: (event: SuperResolutionEvent) => void;
}

export class SuperResolutionClient {
  private worker: Worker | null = null;
  private pending = new Map<number, PendingTask>();
  private loadedModels = new Set<SuperResolutionModelId>();
  private id = 0;
  private disposed = false;

  isModelLoaded(modelId: SuperResolutionModelId): boolean {
    return this.loadedModels.has(modelId);
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
      name: 'cantstop-superres',
    });
    worker.onmessage = (event: MessageEvent<SuperResolutionWorkerResponse>) => {
      this.handleMessage(event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.failAll(
        t(
          'The AI processor stopped unexpectedly. Please try again.',
          'AI 处理进程意外退出，请重试。',
        ),
      );
    };
    worker.onmessageerror = () => {
      this.failAll(
        t(
          'Lost contact with the AI processor. Please try again.',
          '与 AI 处理进程通信失败，请重试。',
        ),
      );
    };
    this.worker = worker;
    return worker;
  }

  private handleMessage(message: SuperResolutionWorkerResponse): void {
    const task = this.pending.get(message.id);
    if (!task) return;
    if (message.kind === 'stage' || message.kind === 'progress') {
      task.onEvent?.(message);
      return;
    }
    this.pending.delete(message.id);
    if (message.kind === 'error') {
      task.reject(new Error(message.message));
      return;
    }
    if (message.kind === 'model-ready') {
      this.loadedModels.add(message.modelId);
      task.resolve(undefined);
      return;
    }
    if (message.kind === 'probe-result') {
      task.resolve({
        width: message.width,
        height: message.height,
        thumbnail: message.thumbnail,
      } satisfies ProbeResult);
      return;
    }
    task.resolve({
      blob: message.blob,
      width: message.width,
      height: message.height,
    } satisfies UpscaleResult);
  }

  private failAll(message: string): void {
    this.worker?.terminate();
    this.worker = null;
    this.loadedModels.clear();
    for (const task of this.pending.values()) {
      task.reject(new Error(message));
    }
    this.pending.clear();
  }

  private schedule<T>(
    request: SuperResolutionWorkerRequest,
    transfer: Transferable[] = [],
    onEvent?: (event: SuperResolutionEvent) => void,
  ): Promise<T> {
    if (this.disposed) {
      return Promise.reject(
        new Error(t('The AI processor has been shut down.', 'AI 处理进程已关闭。')),
      );
    }
    const worker = this.ensureWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(request.id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        onEvent,
      });
      try {
        worker.postMessage(request, transfer);
      } catch (error) {
        this.pending.delete(request.id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  probe(
    file: File,
    onEvent?: (event: SuperResolutionEvent) => void,
  ): Promise<ProbeResult> {
    this.id += 1;
    return this.schedule<ProbeResult>(
      { id: this.id, kind: 'probe', file, language: getLanguage() },
      [],
      onEvent,
    );
  }

  loadModel(
    modelId: SuperResolutionModelId,
    buffer: ArrayBuffer,
    onEvent?: (event: SuperResolutionEvent) => void,
  ): Promise<void> {
    if (this.loadedModels.has(modelId)) return Promise.resolve();
    this.id += 1;
    return this.schedule<void>(
      { id: this.id, kind: 'load-model', modelId, buffer, language: getLanguage() },
      [buffer],
      onEvent,
    );
  }

  upscale(
    file: File,
    modelId: SuperResolutionModelId,
    onEvent?: (event: SuperResolutionEvent) => void,
  ): Promise<UpscaleResult> {
    if (!this.loadedModels.has(modelId)) {
      return Promise.reject(
        new Error(t('The model is not loaded yet.', '模型尚未加载。')),
      );
    }
    this.id += 1;
    return this.schedule<UpscaleResult>(
      { id: this.id, kind: 'upscale', modelId, file, language: getLanguage() },
      [],
      onEvent,
    );
  }

  cancel(): void {
    this.worker?.terminate();
    this.worker = null;
    this.loadedModels.clear();
    for (const task of this.pending.values()) {
      task.reject(new SuperResolutionCancelledError());
    }
    this.pending.clear();
  }

  dispose(): void {
    this.disposed = true;
    this.cancel();
  }
}

let client: SuperResolutionClient | null = null;

export function getSuperResolutionClient(): SuperResolutionClient {
  if (!client) client = new SuperResolutionClient();
  return client;
}
