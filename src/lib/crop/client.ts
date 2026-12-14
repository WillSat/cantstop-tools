import { getLanguage, t } from '../i18n';
import type { CropStage } from './geometry';
import type {
  CropWorkerRequest,
  CropWorkerResponse,
  ExportRequest,
  ExportResponse,
  PreviewResponse,
} from './protocol';

interface Pending {
  resolve: (value: PreviewResponse | ExportResponse) => void;
  reject: (error: Error) => void;
  onStage?: (stage: CropStage) => void;
}

class CropClient {
  private worker: Worker | null = null;
  private pending = new Map<number, Pending>();
  private id = 0;

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
      name: 'cantstop-crop',
    });
    worker.onmessage = (event: MessageEvent<CropWorkerResponse>) => {
      this.handleMessage(event.data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.failAll(
        t(
          'The image processor stopped unexpectedly. Please try again.',
          '图片处理进程意外退出，请重试。',
        ),
      );
    };
    this.worker = worker;
    return worker;
  }

  private handleMessage(message: CropWorkerResponse) {
    const task = this.pending.get(message.id);
    if (!task) return;
    if (message.kind === 'stage') {
      task.onStage?.(message.stage);
      return;
    }
    this.pending.delete(message.id);
    if (message.kind === 'error') {
      task.reject(new Error(message.message));
      return;
    }
    if (message.kind === 'preview') {
      task.resolve({
        blob: new Blob([message.buffer], { type: message.mimeType }),
        width: message.width,
        height: message.height,
        previewWidth: message.previewWidth,
        previewHeight: message.previewHeight,
      });
      return;
    }
    task.resolve({
      blob: new Blob([message.buffer], { type: message.mimeType }),
      mimeType: message.mimeType,
      width: message.width,
      height: message.height,
    });
  }

  private failAll(message: string) {
    this.worker?.terminate();
    this.worker = null;
    for (const task of this.pending.values()) {
      task.reject(new Error(message));
    }
    this.pending.clear();
  }

  private schedule<T extends PreviewResponse | ExportResponse>(
    request: CropWorkerRequest,
    onStage?: (stage: CropStage) => void,
  ): Promise<T> {
    const worker = this.ensureWorker();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(request.id, {
        resolve: resolve as (value: PreviewResponse | ExportResponse) => void,
        reject,
        onStage,
      });
      try {
        worker.postMessage(request);
      } catch (error) {
        this.pending.delete(request.id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  loadPreview(file: File, onStage?: (stage: CropStage) => void): Promise<PreviewResponse> {
    this.id += 1;
    return this.schedule<PreviewResponse>(
      { id: this.id, kind: 'preview', file, language: getLanguage() },
      onStage,
    );
  }

  export(request: ExportRequest, onStage?: (stage: CropStage) => void): Promise<ExportResponse> {
    this.id += 1;
    return this.schedule<ExportResponse>(
      { id: this.id, kind: 'export', ...request, language: getLanguage() },
      onStage,
    );
  }
}

let client: CropClient | null = null;

export function getCropClient(): CropClient {
  if (!client) client = new CropClient();
  return client;
}
