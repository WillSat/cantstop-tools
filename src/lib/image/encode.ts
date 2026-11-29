import type { Mode, OutputFormat } from '../formats';

export interface RasterEncodeOptions {
  format: OutputFormat;
  mode: Mode;
  quality: number;
  /** Hex color used to flatten transparency for formats without alpha. */
  background: string;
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

export function flattenAlpha(image: ImageData, background: string): ImageData {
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

export async function encodeRaster(
  image: ImageData,
  options: RasterEncodeOptions,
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
