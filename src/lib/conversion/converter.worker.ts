import type { OutputFormat } from '../formats';
import { detectSourceFormat } from '../formats';
import type {
  ConversionOptions,
  ConversionStage,
  ConvertPayload,
  ProbePayload,
  WorkerRequest,
  WorkerResponse,
} from './protocol';
import type { LibHeif } from 'libheif-js/libheif-wasm/libheif-bundle.mjs';

interface WorkerScope {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
}

const scope = self as unknown as WorkerScope;

type HeifModule = typeof import('libheif-js/libheif-wasm/libheif-bundle.mjs');

let heifFactoryPromise: Promise<LibHeif> | null = null;

async function getHeif(): Promise<LibHeif> {
  if (!heifFactoryPromise) {
    const pending = (async () => {
      const module: HeifModule = await import('libheif-js/libheif-wasm/libheif-bundle.mjs');
      return module.default();
    })();
    heifFactoryPromise = pending;
    // Do not cache a failed initialisation forever — retry on the next file.
    pending.catch(() => {
      if (heifFactoryPromise === pending) heifFactoryPromise = null;
    });
  }
  return heifFactoryPromise;
}

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function describeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/out of memory|allocation|memory/i.test(raw)) {
    return '图片过大，浏览器内存不足，无法完成处理。';
  }
  if (/heif|heic/i.test(raw)) {
    return '无法解码这个 HEIC / HEIF 文件，它可能使用了不受支持的编码。';
  }
  if (/jxl|jpeg xl/i.test(raw)) {
    return '无法解码这个 JPEG XL 文件，它可能使用了不受支持的编码。';
  }
  if (/decode|invalid|corrupt|unsupported/i.test(raw)) {
    return '无法读取这张图片，文件可能已损坏或格式不受支持。';
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 180) : '处理时出现未知错误。';
}

async function decodeNative(file: File): Promise<ImageData> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas 2D unavailable');
    context.drawImage(bitmap, 0, 0);
    return context.getImageData(0, 0, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

async function decodeHeif(buffer: ArrayBuffer): Promise<ImageData> {
  const libheif = await getHeif();
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(new Uint8Array(buffer));
  if (!images.length) {
    throw new Error('HEIF decoding failed');
  }
  const image =
    images.find((candidate) => candidate.is_primary()) ??
    images.reduce((largest, candidate) =>
      candidate.get_width() * candidate.get_height() > largest.get_width() * largest.get_height()
        ? candidate
        : largest,
    );

  const width = image.get_width();
  const height = image.get_height();
  if (!width || !height) throw new Error('HEIF image has no dimensions');

  const display = await new Promise<{ data: Uint8ClampedArray; width: number; height: number }>(
    (resolve, reject) => {
      image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (data) => {
        if (!data) reject(new Error('HEIF decoding failed'));
        else resolve(data);
      });
    },
  );

  return new ImageData(new Uint8ClampedArray(display.data), width, height);
}

async function decodeJxl(buffer: ArrayBuffer): Promise<ImageData> {
  const { decode } = await import('@jsquash/jxl');
  return decode(buffer);
}

async function decode(file: File): Promise<ImageData> {
  const source = detectSourceFormat(file);
  if (source === 'heic') {
    return decodeHeif(await file.arrayBuffer());
  }
  if (source === 'jxl') {
    return decodeJxl(await file.arrayBuffer());
  }

  try {
    return await decodeNative(file);
  } catch (nativeError) {
    // AVIF is natively decodable in current browsers, but fall back to the
    // WASM decoder for older engines or unusual files.
    if (source === 'avif') {
      try {
        const { decode: decodeAvif } = await import('@jsquash/avif');
        const data = await decodeAvif(await file.arrayBuffer());
        if (data) return data;
      } catch {
        /* fall through to the native error */
      }
    }
    throw nativeError;
  }
}

function parseHexColor(hex: string): [number, number, number] {
  const value = hex.replace('#', '').trim();
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value.padEnd(6, '0').slice(0, 6);
  const int = Number.parseInt(full, 16);
  if (!Number.isFinite(int)) return [255, 255, 255];
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function flattenAlpha(image: ImageData, background: string): ImageData {
  const [br, bg, bb] = parseHexColor(background);
  const source = image.data;
  const output = new Uint8ClampedArray(source.length);
  for (let i = 0; i < source.length; i += 4) {
    const alpha = source[i + 3] / 255;
    output[i] = Math.round(source[i] * alpha + br * (1 - alpha));
    output[i + 1] = Math.round(source[i + 1] * alpha + bg * (1 - alpha));
    output[i + 2] = Math.round(source[i + 2] * alpha + bb * (1 - alpha));
    output[i + 3] = 255;
  }
  return new ImageData(output, image.width, image.height);
}

async function encode(
  image: ImageData,
  options: ConversionOptions,
): Promise<{ buffer: ArrayBuffer; mimeType: string }> {
  const format: OutputFormat = options.format;
  const lossless = options.mode === 'lossless';

  if (format === 'jpg') {
    const { encode: encodeJpeg } = await import('@jsquash/jpeg');
    const flattened = flattenAlpha(image, options.background);
    const buffer = await encodeJpeg(flattened, { quality: options.quality });
    return { buffer, mimeType: 'image/jpeg' };
  }

  if (format === 'png') {
    const { encode: encodePng } = await import('@jsquash/png');
    const buffer = await encodePng(image);
    return { buffer, mimeType: 'image/png' };
  }

  if (format === 'webp') {
    const { encode: encodeWebp } = await import('@jsquash/webp');
    const buffer = lossless
      ? await encodeWebp(image, { lossless: 1, quality: 100, exact: 1, method: 4 })
      : await encodeWebp(image, { quality: options.quality, method: 4 });
    return { buffer, mimeType: 'image/webp' };
  }

  if (format === 'avif') {
    const { encode: encodeAvif } = await import('@jsquash/avif');
    const buffer = lossless
      ? await encodeAvif(image, { lossless: true, speed: 7 })
      : await encodeAvif(image, { quality: options.quality, speed: 6 });
    return { buffer, mimeType: 'image/avif' };
  }

  const { encode: encodeJxl } = await import('@jsquash/jxl');
  const buffer = lossless
    ? await encodeJxl(image, { lossless: true, effort: 3 })
    : await encodeJxl(image, { quality: options.quality, effort: 3 });
  return { buffer, mimeType: 'image/jxl' };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('thumbnail failed'));
    reader.readAsDataURL(blob);
  });
}

async function makeThumbnail(image: ImageData, maxSize = 360): Promise<string> {
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const sourceCanvas = new OffscreenCanvas(image.width, image.height);
  const sourceContext = sourceCanvas.getContext('2d');
  if (!sourceContext) throw new Error('Canvas 2D unavailable');
  sourceContext.putImageData(image, 0, 0);

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');
  context.imageSmoothingQuality = 'high';
  context.drawImage(sourceCanvas, 0, 0, width, height);

  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
  return blobToDataUrl(blob);
}

async function handleProbe(request: Extract<WorkerRequest, { kind: 'probe' }>): Promise<void> {
  const image = await decode(request.file);
  if (!image.width || !image.height) throw new Error('image has no dimensions');
  let thumbnail: string | null = null;
  try {
    thumbnail = await makeThumbnail(image);
  } catch {
    thumbnail = null;
  }
  const payload: ProbePayload = { width: image.width, height: image.height, thumbnail };
  scope.postMessage({ id: request.id, kind: 'probe-result', ...payload });
}

async function handleConvert(request: Extract<WorkerRequest, { kind: 'convert' }>): Promise<void> {
  const stage = (value: ConversionStage) => scope.postMessage({ id: request.id, kind: 'stage', stage: value });
  stage('decoding');
  await nextTick();
  const image = await decode(request.file);

  stage('encoding');
  await nextTick();
  const encoded = await encode(image, request.options);

  let thumbnail: string | null = null;
  try {
    thumbnail = await makeThumbnail(image);
  } catch {
    thumbnail = null;
  }

  const payload: ConvertPayload = {
    buffer: encoded.buffer,
    mimeType: encoded.mimeType,
    width: image.width,
    height: image.height,
    thumbnail,
  };
  scope.postMessage({ id: request.id, kind: 'convert-result', ...payload }, [encoded.buffer]);
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  const task = request.kind === 'probe' ? handleProbe(request) : handleConvert(request);
  task.catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      kind: 'error',
      message: describeError(error),
    });
  });
});
