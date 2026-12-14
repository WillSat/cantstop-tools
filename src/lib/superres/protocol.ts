import type { Language } from '../i18n';
import type { SuperResolutionModelId } from './models';

export type SuperResolutionStage = 'initialize' | 'process' | 'encode';

export type RuntimePhase = 'manifest' | 'assets' | 'verify' | 'import' | 'ready';

export interface RuntimeProgress {
  phase: RuntimePhase;
  loaded: number;
  total: number;
}

export type SuperResolutionWorkerRequest =
  | {
      id: number;
      kind: 'probe';
      file: File;
      language: Language;
    }
  | {
      id: number;
      kind: 'prepare-runtime';
      language: Language;
    }
  | {
      id: number;
      kind: 'load-model';
      modelId: SuperResolutionModelId;
      buffer: ArrayBuffer;
      language: Language;
    }
  | {
      id: number;
      kind: 'upscale';
      modelId: SuperResolutionModelId;
      file: File;
      language: Language;
    };

export type SuperResolutionWorkerResponse =
  | {
      id: number;
      kind: 'probe-result';
      width: number;
      height: number;
      thumbnail: string | null;
    }
  | {
      id: number;
      kind: 'runtime-progress';
      phase: RuntimePhase;
      loaded: number;
      total: number;
    }
  | {
      id: number;
      kind: 'runtime-ready';
      version: string;
    }
  | {
      id: number;
      kind: 'model-ready';
      modelId: SuperResolutionModelId;
    }
  | {
      id: number;
      kind: 'stage';
      stage: SuperResolutionStage;
      tileDone?: number;
      tileTotal?: number;
    }
  | {
      id: number;
      kind: 'progress';
      stage: 'process';
      done: number;
      total: number;
    }
  | {
      id: number;
      kind: 'result';
      blob: Blob;
      width: number;
      height: number;
    }
  | {
      id: number;
      kind: 'error';
      message: string;
    };
