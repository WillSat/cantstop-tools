export type OutputFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'jxl';
export type Mode = 'lossy' | 'lossless';
export type SourceFormat = 'heic' | 'avif' | 'jxl' | 'png' | 'webp' | 'jpg' | 'unknown';

export interface FormatSpec {
  id: OutputFormat;
  name: string;
  ext: string;
  mimeType: string;
  description: string;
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
    description: '兼容性最好，适合照片。',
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
    description: '无损，支持透明。',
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
    description: '体积与兼容性均衡。',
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
    description: '同体积下画质更好。',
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
    description: '压缩效率出色，兼容性有限。',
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

export interface FormatSupportRow {
  id: string;
  label: string;
  read: boolean;
  lossy: boolean;
  lossless: boolean;
  alpha: boolean;
  note?: string;
}

export const FORMAT_SUPPORT_ROWS: FormatSupportRow[] = [
  {
    id: 'heic',
    label: 'HEIC / HEIF',
    read: true,
    lossy: false,
    lossless: false,
    alpha: true,
    note: '仅支持读取',
  },
  { id: 'avif', label: 'AVIF', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'jxl', label: 'JPEG XL', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'png', label: 'PNG', read: true, lossy: false, lossless: true, alpha: true },
  { id: 'webp', label: 'WebP', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'jpg', label: 'JPG', read: true, lossy: true, lossless: false, alpha: false },
];

export const MODE_META: Record<Mode, { label: string; en: string; description: string }> = {
  lossy: {
    label: '有损',
    en: 'LOSSY',
    description: '体积更小，质量可调。',
  },
  lossless: {
    label: '无损',
    en: 'LOSSLESS',
    description: '像素完全保留。',
  },
};

export function modeDisabledReason(format: OutputFormat, mode: Mode): string | null {
  if (supportsMode(format, mode)) return null;
  return format === 'jpg'
    ? 'JPG 仅支持有损压缩'
    : format === 'png'
      ? 'PNG 仅支持无损压缩'
      : '该格式不支持此模式';
}
