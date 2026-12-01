import { t } from './i18n';

export type OutputFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'jxl';
export type Mode = 'lossy' | 'lossless';
export type SourceFormat = 'heic' | 'avif' | 'jxl' | 'png' | 'webp' | 'jpg' | 'unknown';

/** Static copy is stored as [English, Chinese]; resolve it with `t` when rendering. */
export type Bilingual = readonly [english: string, chinese: string];

export interface FormatSpec {
  id: OutputFormat;
  name: string;
  ext: string;
  mimeType: string;
  description: Bilingual;
  modes: Mode[];
  defaultMode: Mode;
  defaultQuality: number;
  supportsAlpha: boolean;
}

export const OUTPUT_FORMATS: FormatSpec[] = [
  {
    id: 'jpg',
    name: 'JPG',
    ext: 'jpg',
    mimeType: 'image/jpeg',
    description: ['Best compatibility, ideal for photos.', '兼容性最好，适合照片。'],
    modes: ['lossy'],
    defaultMode: 'lossy',
    defaultQuality: 84,
    supportsAlpha: false,
  },
  {
    id: 'png',
    name: 'PNG',
    ext: 'png',
    mimeType: 'image/png',
    description: ['Lossless, with transparency.', '无损，支持透明。'],
    modes: ['lossless'],
    defaultMode: 'lossless',
    defaultQuality: 100,
    supportsAlpha: true,
  },
  {
    id: 'webp',
    name: 'WebP',
    ext: 'webp',
    mimeType: 'image/webp',
    description: ['Balanced size and compatibility.', '体积与兼容性均衡。'],
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 82,
    supportsAlpha: true,
  },
  {
    id: 'avif',
    name: 'AVIF',
    ext: 'avif',
    mimeType: 'image/avif',
    description: ['Better quality at the same size.', '同体积下画质更好。'],
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 62,
    supportsAlpha: true,
  },
  {
    id: 'jxl',
    name: 'JXL',
    ext: 'jxl',
    mimeType: 'image/jxl',
    description: ['Superb compression, limited compatibility.', '压缩效率出色，兼容性有限。'],
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 82,
    supportsAlpha: true,
  },
];

export const OUTPUT_FORMAT_MAP: Record<OutputFormat, FormatSpec> = Object.fromEntries(
  OUTPUT_FORMATS.map((format) => [format.id, format]),
) as Record<OutputFormat, FormatSpec>;

export const KNOWN_EXTENSIONS = [
  'heic',
  'heif',
  'hif',
  'avif',
  'jxl',
  'png',
  'webp',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
];

export const FILE_ACCEPT = [
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/avif',
  'image/jxl',
  'image/png',
  'image/webp',
  'image/jpeg',
  ...KNOWN_EXTENSIONS.map((ext) => `.${ext}`),
].join(',');

export const SOURCE_LABEL: Record<SourceFormat, string> = {
  heic: 'HEIC',
  avif: 'AVIF',
  jxl: 'JXL',
  png: 'PNG',
  webp: 'WebP',
  jpg: 'JPG',
  unknown: '未知',
};

/** Source label for the active language; technical labels are shared. */
export function sourceLabel(source: SourceFormat): string {
  return source === 'unknown' ? t('Unknown', '未知') : SOURCE_LABEL[source];
}

export function detectSourceFormat(file: File): SourceFormat {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';

  if (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence'
  ) {
    return 'heic';
  }
  if (mime === 'image/avif') return 'avif';
  if (mime === 'image/jxl') return 'jxl';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg';

  if (ext === 'heic' || ext === 'heif' || ext === 'hif') return 'heic';
  if (ext === 'avif') return 'avif';
  if (ext === 'jxl') return 'jxl';
  if (ext === 'png') return 'png';
  if (ext === 'webp') return 'webp';
  if (ext === 'jpg' || ext === 'jpeg' || ext === 'jpe' || ext === 'jfif') return 'jpg';
  return 'unknown';
}

/** Only HEIC/HEIF and JPEG XL need a WASM decoder for reading. */
export function needsWorkerDecode(source: SourceFormat): boolean {
  return source === 'heic' || source === 'jxl';
}

export function supportsMode(format: OutputFormat, mode: Mode): boolean {
  return OUTPUT_FORMAT_MAP[format].modes.includes(mode);
}

export const MODE_META: Record<Mode, { label: Bilingual; en: string; description: Bilingual }> = {
  lossy: {
    label: ['Lossy', '有损'],
    en: 'LOSSY',
    description: ['Smaller files, adjustable quality.', '体积更小，质量可调。'],
  },
  lossless: {
    label: ['Lossless', '无损'],
    en: 'LOSSLESS',
    description: ['Pixels preserved exactly.', '像素完全保留。'],
  },
};

export function modeDisabledReason(format: OutputFormat, mode: Mode): string | null {
  if (supportsMode(format, mode)) return null;
  return format === 'jpg'
    ? t('JPG only supports lossy compression', 'JPG 仅支持有损压缩')
    : format === 'png'
      ? t('PNG only supports lossless compression', 'PNG 仅支持无损压缩')
      : t('This mode is unavailable for this format', '该格式不支持此模式');
}
