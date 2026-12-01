import { decodeImageFile, describeImageError } from '../image/decode';
import { encodeRaster } from '../image/encode';
import { warpQuadToImageData } from './geometry';
import { setCurrentLanguage } from '../i18n';
import type { CropWorkerRequest, CropWorkerResponse, ExportRequest } from './protocol';

interface WorkerScope {
  postMessage(message: CropWorkerResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<CropWorkerRequest>) => void,
  ): void;
}

const scope = self as unknown as WorkerScope;

const PREVIEW_MAX_SIDE = 1800;

interface CacheEntry {
  key: string;
  image: ImageData;
}

let cache: CacheEntry | null = null;

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

async function getImage(file: File): Promise<ImageData> {
  const key = fileKey(file);
  if (cache?.key === key) return cache.image;
  const image = await decodeImageFile(file);
  if (!image.width || !image.height) throw new Error('image has no dimensions');
  cache = { key, image };
  return image;
}

interface PreviewData {
  buffer: ArrayBuffer;
  mimeType: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
}

async function createPreview(file: File): Promise<PreviewData> {
  const image = await getImage(file);
  const scale = Math.min(1, PREVIEW_MAX_SIDE / Math.max(image.width, image.height));
  const previewWidth = Math.max(1, Math.round(image.width * scale));
  const previewHeight = Math.max(1, Math.round(image.height * scale));

  const bitmap = await createImageBitmap(image);
  try {
    const canvas = new OffscreenCanvas(previewWidth, previewHeight);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D unavailable');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, previewWidth, previewHeight);
    return {
      buffer: await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 })).arrayBuffer(),
      mimeType: 'image/webp',
      width: image.width,
      height: image.height,
      previewWidth,
      previewHeight,
    };
  } finally {
    bitmap.close();
  }
}

async function renderCrop(image: ImageData, request: ExportRequest): Promise<ImageData> {
  const crop = request.crop;
  if (!crop) throw new Error('missing crop rect');
  const width = Math.max(1, Math.round(request.output.width));
  const height = Math.max(1, Math.round(request.output.height));

  const bitmap = await createImageBitmap(image);
  try {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D unavailable');
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      bitmap,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      width,
      height,
    );
    return context.getImageData(0, 0, width, height);
  } finally {
    bitmap.close();
  }
}

async function handlePreview(
  request: Extract<CropWorkerRequest, { kind: 'preview' }>,
): Promise<void> {
  const { buffer, ...meta } = await createPreview(request.file);
  scope.postMessage(
    {
      id: request.id,
      kind: 'preview',
      buffer,
      ...meta,
    },
    [buffer],
  );
}

async function handleExport(request: Extract<CropWorkerRequest, { kind: 'export' }>): Promise<void> {
  const stage = (value: 'decode' | 'process' | 'encode') =>
    scope.postMessage({ id: request.id, kind: 'stage', stage: value });

  stage('decode');
  await new Promise((resolve) => setTimeout(resolve, 0));
  const image = await getImage(request.file);

  stage('process');
  await new Promise((resolve) => setTimeout(resolve, 0));
  const outputWidth = Math.max(1, Math.round(request.output.width));
  const outputHeight = Math.max(1, Math.round(request.output.height));
  const rendered = request.quad
    ? warpQuadToImageData(image, request.quad, outputWidth, outputHeight)
    : await renderCrop(image, request);

  stage('encode');
  await new Promise((resolve) => setTimeout(resolve, 0));
  const encoded = await encodeRaster(rendered, {
    format: request.format,
    mode: request.format === 'png' ? 'lossless' : 'lossy',
    quality: request.quality,
    background: '#ffffff',
  });

  scope.postMessage(
    {
      id: request.id,
      kind: 'export',
      buffer: encoded.buffer,
      mimeType: encoded.mimeType,
      width: rendered.width,
      height: rendered.height,
    },
    [encoded.buffer],
  );
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  setCurrentLanguage(request.language);
  const task = request.kind === 'preview' ? handlePreview(request) : handleExport(request);
  task.catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      kind: 'error',
      message: describeImageError(error),
    });
  });
});
