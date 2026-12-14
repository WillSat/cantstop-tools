export type MetronomeUnit = 'bpm' | 'seconds';
export type MetronomeSound = 'wood' | 'click' | 'beep';

export const BPM_MIN = 20;
export const BPM_MAX = 300;
export const SECONDS_MIN = 60 / BPM_MAX;
export const SECONDS_MAX = 60 / BPM_MIN;
export const DEFAULT_SECONDS = 0.5;

export interface SoundPreset {
  id: MetronomeSound;
  /** English copy; render through t() so the active language is respected. */
  labelEn: string;
  descriptionEn: string;
  /** Chinese copy, passed to t() as the fallback argument. */
  label: string;
  description: string;
}

export const SOUND_PRESETS: SoundPreset[] = [
  {
    id: 'wood',
    labelEn: 'Wood',
    descriptionEn: 'Warm, short tone',
    label: '木质',
    description: '温暖短音',
  },
  {
    id: 'click',
    labelEn: 'Click',
    descriptionEn: 'High-frequency click',
    label: '清脆',
    description: '高频点击',
  },
  {
    id: 'beep',
    labelEn: 'Beep',
    descriptionEn: 'Bright cue',
    label: '电子',
    description: '明亮提示',
  },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function clampSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SECONDS;
  return Math.round(clamp(value, SECONDS_MIN, SECONDS_MAX) * 1000) / 1000;
}

export function bpmToSeconds(bpm: number): number {
  return clampSeconds(60 / clamp(Math.round(bpm), BPM_MIN, BPM_MAX));
}

export function secondsToBpm(seconds: number): number {
  return Math.round(60 / clampSeconds(seconds));
}
