export const FFT_SIZES = [2048, 4096, 8192, 16384] as const;
export type FftSize = (typeof FFT_SIZES)[number];
export type PeakCount = 3 | 4 | 5;

export interface SpectrogramSettings {
  fftSize: FftSize;
  smoothing: number;
  dbMin: number;
  dbMax: number;
  freqMin: number;
  freqMax: number;
  peakCount: PeakCount;
  historySeconds: number;
  maxHold: boolean;
}

export const DEFAULT_SETTINGS: SpectrogramSettings = {
  fftSize: 8192,
  smoothing: 0.8,
  dbMin: -140,
  dbMax: -20,
  freqMin: 10,
  freqMax: 20000,
  peakCount: 4,
  historySeconds: 20,
  maxHold: true,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function normalizeSettings(input: SpectrogramSettings): SpectrogramSettings {
  const fftSize = (FFT_SIZES as readonly number[]).includes(input.fftSize)
    ? input.fftSize
    : DEFAULT_SETTINGS.fftSize;
  const dbMax = Math.round(clamp(input.dbMax, -80, 0) / 5) * 5;
  let dbMin = Math.round(clamp(input.dbMin, -160, -30) / 5) * 5;
  if (dbMin > dbMax - 20) dbMin = dbMax - 20;
  const freqMin = Math.round(clamp(input.freqMin, 10, 20000));
  const freqMax = Math.round(clamp(input.freqMax, freqMin * 1.2, 24000));
  const peakCount = ([3, 4, 5] as number[]).includes(input.peakCount)
    ? input.peakCount
    : DEFAULT_SETTINGS.peakCount;
  return {
    fftSize,
    smoothing: Math.round(clamp(input.smoothing, 0, 0.95) * 100) / 100,
    dbMin,
    dbMax,
    freqMin,
    freqMax,
    peakCount,
    historySeconds: Math.round(clamp(input.historySeconds, 5, 60)),
    maxHold: Boolean(input.maxHold),
  };
}

export function frequencyToX(freq: number, min: number, max: number, width: number): number {
  if (max <= min || width <= 0) return 0;
  const ratio = Math.log(freq / min) / Math.log(max / min);
  return clamp(ratio, 0, 1) * width;
}

export function xToFrequency(x: number, min: number, max: number, width: number): number {
  if (max <= min || width <= 0) return min;
  return min * Math.pow(max / min, clamp(x / width, 0, 1));
}

/** Fractional FFT bin for every output pixel, so log frequency maps linearly in pixels. */
export function buildLogBins(
  width: number,
  sampleRate: number,
  fftSize: number,
  min: number,
  max: number,
): Float32Array {
  const bins = new Float32Array(Math.max(0, Math.ceil(width)));
  if (bins.length === 0 || fftSize <= 0 || sampleRate <= 0) return bins;
  const binHz = sampleRate / fftSize;
  for (let x = 0; x < bins.length; x += 1) {
    bins[x] = xToFrequency(x, min, max, width) / binHz;
  }
  return bins;
}

export function sampleSpectrum(data: Float32Array, bins: Float32Array, index: number): number {
  if (data.length === 0 || bins.length === 0) return Number.NEGATIVE_INFINITY;
  const bin = bins[Math.min(index, bins.length - 1)];
  const lo = Math.floor(bin);
  const hi = lo + 1;
  if (lo < 0) return data[0];
  if (lo >= data.length - 1) return data[data.length - 1];
  const frac = bin - lo;
  return data[lo] * (1 - frac) + data[hi] * frac;
}

export interface Peak {
  bin: number;
  frequency: number;
  db: number;
}

/**
 * Local maxima in the FFT bins, greedily thinned by a minimum log-frequency gap.
 * This keeps close harmonics from producing overlapping labels while retaining
 * the strongest peaks.
 */
export function detectPeaks(
  data: Float32Array,
  sampleRate: number,
  fftSize: number,
  minFreq: number,
  maxFreq: number,
  count: PeakCount,
  floorDb: number,
): Peak[] {
  if (data.length < 5 || sampleRate <= 0 || fftSize <= 0) return [];
  const binHz = sampleRate / fftSize;
  const start = Math.max(2, Math.ceil(minFreq / binHz));
  const end = Math.min(data.length - 3, Math.floor(maxFreq / binHz));
  if (end <= start) return [];

  const candidates: Peak[] = [];
  for (let i = start; i <= end; i += 1) {
    const db = data[i];
    if (!Number.isFinite(db) || db < floorDb) continue;
    if (!(db > data[i - 1] && db >= data[i + 1])) continue;
    const left = Math.min(data[i - 3], data[i - 6] ?? data[i - 3]);
    const right = Math.min(data[i + 3], data[i + 6] ?? data[i + 3]);
    if (db - Math.max(left, right) < 2) continue;
    candidates.push({ bin: i, frequency: i * binHz, db });
  }

  candidates.sort((a, b) => b.db - a.db);
  const selected: Peak[] = [];
  const minLogGap = Math.log(2) / 12; // one semitone
  for (const peak of candidates) {
    if (selected.length >= count) break;
    const tooClose = selected.some(
      (other) => Math.abs(Math.log(peak.frequency / other.frequency)) < minLogGap,
    );
    if (!tooClose) selected.push(peak);
  }
  return selected.sort((a, b) => a.frequency - b.frequency);
}

export function formatPeakHz(freq: number): string {
  return `${Math.round(freq)} Hz`;
}

export function axisFrequencyLabel(freq: number): string | null {
  if (freq === 10) return '10';
  if (freq === 100) return '100';
  if (freq === 1000) return '1k';
  if (freq === 10000) return '10k';
  return null;
}

export function visibleFrequencyTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  for (let exponent = 1; exponent <= 5; exponent += 1) {
    const base = 10 ** exponent;
    for (const multiplier of [1, 2, 5]) {
      const value = base * multiplier;
      if (value >= min && value <= max) ticks.push(value);
    }
  }
  return ticks;
}

export function dbTicks(min: number, max: number): number[] {
  const span = max - min;
  const step = span > 100 ? 20 : span > 50 ? 10 : 5;
  const ticks: number[] = [];
  const start = Math.ceil(min / step) * step;
  for (let value = start; value <= max; value += step) ticks.push(value);
  return ticks;
}

export function timeStepForWindow(seconds: number): number {
  if (seconds >= 20) return 10;
  if (seconds >= 10) return 5;
  return 2;
}

const COLOR_STOPS: Array<[number, [number, number, number]]> = [
  [0, [4, 3, 10]],
  [0.1, [20, 6, 38]],
  [0.24, [55, 10, 68]],
  [0.38, [89, 16, 84]],
  [0.52, [125, 23, 78]],
  [0.65, [164, 40, 60]],
  [0.77, [207, 78, 37]],
  [0.87, [244, 138, 26]],
  [0.94, [255, 203, 62]],
  [1, [255, 249, 192]],
];

function buildColormap(): Uint8ClampedArray {
  const map = new Uint8ClampedArray(256 * 3);
  for (let index = 0; index < 256; index += 1) {
    const t = index / 255;
    let left = COLOR_STOPS[0];
    let right = COLOR_STOPS[COLOR_STOPS.length - 1];
    for (let i = 0; i < COLOR_STOPS.length - 1; i += 1) {
      if (t >= COLOR_STOPS[i][0] && t <= COLOR_STOPS[i + 1][0]) {
        left = COLOR_STOPS[i];
        right = COLOR_STOPS[i + 1];
        break;
      }
    }
    const span = right[0] - left[0] || 1;
    const f = (t - left[0]) / span;
    map[index * 3] = left[1][0] + (right[1][0] - left[1][0]) * f;
    map[index * 3 + 1] = left[1][1] + (right[1][1] - left[1][1]) * f;
    map[index * 3 + 2] = left[1][2] + (right[1][2] - left[1][2]) * f;
  }
  return map;
}

export const COLORMAP = buildColormap();

export function dbToColorIndex(db: number, min: number, max: number): number {
  const t = clamp((db - min) / Math.max(1e-6, max - min), 0, 1);
  return Math.round(Math.pow(t, 0.92) * 255) * 3;
}
