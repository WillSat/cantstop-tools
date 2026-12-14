import { getLanguage, t } from './i18n';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function formatBytes(bytes: number, decimals = 1): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  const digits = i === 0 ? 0 : value >= 100 ? 0 : decimals;
  return `${value.toFixed(digits)} ${units[i]}`;
}

export function formatPercent(value: number): string {
  return `${Math.abs(value).toFixed(0)}%`;
}

export function sizeDelta(
  input: number,
  output: number,
): {
  label: string;
  direction: 'smaller' | 'larger' | 'equal';
} {
  if (!input || !output) return { label: '—', direction: 'equal' };
  const change = (output - input) / input;
  if (Math.abs(change) < 0.005) return { label: '±0%', direction: 'equal' };
  if (change < 0) return { label: `−${formatPercent(change * 100)}`, direction: 'smaller' };
  return { label: `+${formatPercent(change * 100)}`, direction: 'larger' };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** "holiday.photo.HEIC" -> "holiday.photo" */
export function stripExtension(name: string): string {
  const index = name.lastIndexOf('.');
  if (index <= 0) return name;
  return name.slice(0, index);
}

export function baseName(name: string): string {
  const base = stripExtension(name)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return base.length > 0 ? base : 'image';
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(getLanguage() === 'zh' ? 'zh-CN' : 'en-US').format(value);
}

export function formatDimensions(width?: number, height?: number): string | null {
  if (!width || !height) return null;
  return `${formatNumber(width)} × ${formatNumber(height)} px`;
}

export function qualifyQuality(value: number): string {
  if (value >= 95) return t('Near-lossless', '几乎无损');
  if (value >= 85) return t('High quality', '高质量');
  if (value >= 70) return t('Balanced', '均衡');
  if (value >= 50) return t('Smaller file', '更小体积');
  return t('Tiny file', '极小体积');
}

export function todayStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Small promise concurrency limiter, used to keep preview decoding gentle. */
export function createLimiter(limit: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  const next = () => {
    if (active >= limit) return;
    const run = queue.shift();
    if (!run) return;
    active += 1;
    run();
  };

  return function limitTask<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active -= 1;
            next();
          });
      });
      next();
    });
  };
}
