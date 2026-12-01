import type { CropStage, Point } from './geometry';
import type { CropOutputFormat } from './presets';
import type { Language } from '../i18n';

export interface CropSourceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreviewResponse {
  blob: Blob;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
}

export interface ExportResponse {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
}

export interface ExportRequest {
  file: File;
  format: CropOutputFormat;
  quality: number;
  output: { width: number; height: number };
  /** Plain crop, in source pixels. */
  crop?: CropSourceRect;
  /** Perspective correction corners, normalised (TL, TR, BR, BL). */
  quad?: Point[];
}

export type CropWorkerRequest =
  | { id: number; kind: 'preview'; file: File; language: Language }
  | ({ id: number; kind: 'export'; language: Language } & ExportRequest);

export type CropWorkerResponse =
  | { id: number; kind: 'stage'; stage: CropStage }
  | {
      id: number;
      kind: 'preview';
      buffer: ArrayBuffer;
      mimeType: string;
      width: number;
      height: number;
      previewWidth: number;
      previewHeight: number;
    }
  | {
      id: number;
      kind: 'export';
      buffer: ArrayBuffer;
      mimeType: string;
      width: number;
      height: number;
    }
  | { id: number; kind: 'error'; message: string };
