import { detectSourceFormat } from '../formats';
import { t } from '../i18n';
import type { LibHeif } from 'libheif-js/libheif-wasm/libheif-bundle.mjs';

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

export function describeImageError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/out of memory|allocation|memory/i.test(raw)) {
    return t(
      'This image is too large for the browser to process.',
      '图片过大，浏览器内存不足，无法完成处理。',
    );
  }
  if (/heif|heic/i.test(raw)) {
    return t(
      'Could not decode this HEIC / HEIF file. It may use an unsupported encoding.',
      '无法解码这个 HEIC / HEIF 文件，它可能使用了不受支持的编码。',
    );
  }
  if (/jxl|jpeg xl/i.test(raw)) {
    return t(
      'Could not decode this JPEG XL file. It may use an unsupported encoding.',
      '无法解码这个 JPEG XL 文件，它可能使用了不受支持的编码。',
    );
  }
  if (/decode|invalid|corrupt|unsupported/i.test(raw)) {
    return t(
      'Could not read this image. The file may be corrupted or in an unsupported format.',
      '无法读取这张图片，文件可能已损坏或格式不受支持。',
    );
  }
  const trimmed = raw.trim();
  return trimmed.length > 0
    ? trimmed.slice(0, 180)
    : t('An unknown error occurred while processing.', '处理时出现未知错误。');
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

/**
 * Decode any supported input file to raw pixels.
 * HEIC / HEIF go through libheif, JPEG XL through libjxl, everything else
 * through the browser's native decoder (with a WASM AVIF fallback).
 */
export async function decodeImageFile(file: File): Promise<ImageData> {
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
