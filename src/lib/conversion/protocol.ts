import type { Mode, OutputFormat } from '../formats';
import type { Language } from '../i18n';

export interface ConversionOptions {
  format: OutputFormat;
  mode: Mode;
  quality: number;
  /** Hex color used to flatten transparency for formats without alpha. */
  background: string;
  /** Carry readable EXIF/XMP metadata into JPG/PNG exports. */
  preserveMetadata: boolean;
}

export type ConversionStage = 'decoding' | 'encoding';

export type WorkerRequest =
  | { id: number; kind: 'probe'; file: File; language: Language }
  | { id: number; kind: 'convert'; file: File; options: ConversionOptions; language: Language };

export interface ProbePayload {
  width: number;
  height: number;
  thumbnail: string | null;
}

export interface ConvertPayload extends ProbePayload {
  buffer: ArrayBuffer;
  mimeType: string;
}

export type WorkerResponse =
  | { id: number; kind: 'stage'; stage: ConversionStage }
  | ({ id: number; kind: 'probe-result' } & ProbePayload)
  | ({ id: number; kind: 'convert-result' } & ConvertPayload)
  | { id: number; kind: 'error'; message: string };
