import { getLanguage, t } from '../i18n';
import type { SuperResolutionModelId } from './models';
import type {
  RuntimePhase,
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
    }
  | {
      kind: 'runtime-progress';
      phase: RuntimePhase;
      loaded: number;
      total: number;
    };

export class SuperResolutionCancelledError extends Error {
  constructor() {
    super('cancelled');
    this.name = 'AbortError';
  }
}

type RequestKind = SuperResolutionWorkerRequest['kind'];

interface PendingTask {
  kind: RequestKind;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  onEvent?: (event: SuperResolutionEvent) => void;
}

export class SuperResolutionClient {
  private worker: Worker | null = null;
  private pending = new Map<number, PendingTask>();
  private loadedModels = new Set<SuperResolutionModelId>();
  private runtimeReady = false;
  private id = 0;
  private disposed = false;

  isModelLoaded(modelId: SuperResolutionModelId): boolean {
    return this.loadedModels.has(modelId);
  }

  isRuntimeReady(): boolean {
    return this.runtimeReady;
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
    if (
      message.kind === 'stage' ||
      message.kind === 'progress' ||
      message.kind === 'runtime-progress'
    ) {
      if (message.kind === 'runtime-progress') {
        task.onEvent?.({
          kind: 'runtime-progress',
          phase: message.phase,
          loaded: message.loaded,
          total: message.total,
        });
      } else if (message.kind === 'progress') {
        task.onEvent?.({
          kind: 'progress',
          stage: 'process',
          done: message.done,
          total: message.total,
        });
      } else {
        task.onEvent?.({
          kind: 'stage',
          stage: message.stage,
          tileDone: message.tileDone,
          tileTotal: message.tileTotal,
        });
      }
      return;
    }
    if (message.kind === 'runtime-ready') {
      this.runtimeReady = true;
      // Other in-flight tasks (e.g. load-model) keep waiting for their own result.
      if (task.kind === 'prepare-runtime') {
        this.pending.delete(message.id);
        task.resolve(undefined);
      }
      return;
    }
    this.pending.delete(message.id);
    if (message.kind === 'error') {
      task.reject(new Error(message.message));
      return;
    }
    if (message.kind === 'model-ready') {
      this.runtimeReady = true;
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
    this.runtimeReady = false;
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
        kind: request.kind,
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

  probe(file: File, onEvent?: (event: SuperResolutionEvent) => void): Promise<ProbeResult> {
    this.id += 1;
    return this.schedule<ProbeResult>(
      { id: this.id, kind: 'probe', file, language: getLanguage() },
      [],
      onEvent,
    );
  }

  /**
   * Load and verify the self-hosted ONNX Runtime Web bundle in the worker.
   * Safe to call repeatedly; resolves immediately once the runtime is ready.
   */
  prepareRuntime(onEvent?: (event: SuperResolutionEvent) => void): Promise<void> {
    if (this.disposed) {
      return Promise.reject(
        new Error(t('The AI processor has been shut down.', 'AI 处理进程已关闭。')),
      );
    }
    if (this.runtimeReady) return Promise.resolve();
    this.id += 1;
    return this.schedule<void>(
      { id: this.id, kind: 'prepare-runtime', language: getLanguage() },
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
      return Promise.reject(new Error(t('The model is not loaded yet.', '模型尚未加载。')));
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
    this.runtimeReady = false;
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
