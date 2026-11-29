export type OutputFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'jxl';
export type Mode = 'lossy' | 'lossless';
export type SourceFormat = 'heic' | 'avif' | 'jxl' | 'png' | 'webp' | 'jpg' | 'unknown';

export interface FormatSpec {
  id: OutputFormat;
  name: string;
  fullName: string;
  ext: string;
  mimeType: string;
  description: string;
  modes: Mode[];
  defaultMode: Mode;
  defaultQuality: number;
  supportsAlpha: boolean;
  qualityHint: string;
  codec: string;
}

export const OUTPUT_FORMATS: FormatSpec[] = [
  {
    id: 'jpg',
    name: 'JPG',
    fullName: 'JPEG',
    ext: 'jpg',
    mimeType: 'image/jpeg',
    description: '兼容性最好，适合照片。透明区域会以背景色填充。',
    modes: ['lossy'],
    defaultMode: 'lossy',
    defaultQuality: 84,
    supportsAlpha: false,
    qualityHint: '建议 80–90。高于 95 后，体积增加明显而观感提升有限。',
    codec: 'MozJPEG',
  },
  {
    id: 'png',
    name: 'PNG',
    fullName: 'PNG',
    ext: 'png',
    mimeType: 'image/png',
    description: '像素级无损，支持透明。适合截图、图标与线条图形。',
    modes: ['lossless'],
    defaultMode: 'lossless',
    defaultQuality: 100,
    supportsAlpha: true,
    qualityHint: 'PNG 使用无损压缩，没有质量参数。',
    codec: 'OxiPNG',
  },
  {
    id: 'webp',
    name: 'WebP',
    fullName: 'WebP',
    ext: 'webp',
    mimeType: 'image/webp',
    description: '体积与兼容性兼顾，同时提供有损与无损两种模式。',
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 82,
    supportsAlpha: true,
    qualityHint: '有损模式建议 75–85；无损模式会完整保留每个像素。',
    codec: 'libwebp',
  },
  {
    id: 'avif',
    name: 'AVIF',
    fullName: 'AVIF',
    ext: 'avif',
    mimeType: 'image/avif',
    description: '同体积下画质更好，基于 AV1 编码，是 HEIF 容器的现代形态。',
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 62,
    supportsAlpha: true,
    qualityHint: 'AVIF 的质量尺度与 JPEG 不同：建议 45–70，数值增长带来的体积增长更陡。',
    codec: 'libavif',
  },
  {
    id: 'jxl',
    name: 'JXL',
    fullName: 'JPEG XL',
    ext: 'jxl',
    mimeType: 'image/jxl',
    description: '面向下一代的无损与有损格式，压缩效率出色，浏览器支持仍有限。',
    modes: ['lossy', 'lossless'],
    defaultMode: 'lossy',
    defaultQuality: 82,
    supportsAlpha: true,
    qualityHint: '有损模式建议 75–90；无损模式适合归档与二次编辑。',
    codec: 'libjxl',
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

export const SOURCE_MIME: Partial<Record<SourceFormat, string>> = {
  avif: 'image/avif',
  png: 'image/png',
  webp: 'image/webp',
  jpg: 'image/jpeg',
};

/** Formats that we can turn into raw pixels in the worker with the native decoder. */
export function isNativeDecodable(source: SourceFormat): boolean {
  return source === 'png' || source === 'webp' || source === 'jpg' || source === 'avif';
}

export function detectSourceFormat(file: File): SourceFormat {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';

  if (mime === 'image/heic' || mime === 'image/heif' || mime === 'image/heic-sequence' || mime === 'image/heif-sequence') return 'heic';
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
  fullName: string;
  read: boolean;
  lossy: boolean;
  lossless: boolean;
  alpha: boolean;
  note?: string;
}

export const FORMAT_SUPPORT_ROWS: FormatSupportRow[] = [
  {
    id: 'heic',
    label: 'HEIC',
    fullName: 'HEIF / HEIC',
    read: true,
    lossy: false,
    lossless: false,
    alpha: true,
    note: '仅读取：浏览器没有 HEVC 编码器',
  },
  { id: 'avif', label: 'AVIF', fullName: 'AVIF', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'jxl', label: 'JXL', fullName: 'JPEG XL', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'png', label: 'PNG', fullName: 'PNG', read: true, lossy: false, lossless: true, alpha: true },
  { id: 'webp', label: 'WebP', fullName: 'WebP', read: true, lossy: true, lossless: true, alpha: true },
  { id: 'jpg', label: 'JPG', fullName: 'JPEG', read: true, lossy: true, lossless: false, alpha: false },
];

export const MODE_META: Record<
  Mode,
  { label: string; en: string; description: string; detail: string }
> = {
  lossy: {
    label: '有损',
    en: 'LOSSY',
    description: '用少量细节换取更小的体积。',
    detail: '质量越高，细节保留越多，文件也越大。',
  },
  lossless: {
    label: '无损',
    en: 'LOSSLESS',
    description: '完整保留每个像素的原始数值。',
    detail: '文件通常更大，但可以反复编辑而不再损失画质。',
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
