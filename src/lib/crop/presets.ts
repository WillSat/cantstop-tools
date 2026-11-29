import type { CropStage } from './geometry';

export type CropOutputFormat = 'jpg' | 'png' | 'webp';

export type RatioPresetId =
  | 'free'
  | '1:1'
  | '4:3'
  | '3:2'
  | '16:9'
  | '9:16'
  | '3:4'
  | '2:3'
  | 'custom';

export interface RatioPreset {
  id: RatioPresetId;
  label: string;
  ratio: number | null;
}

export const RATIO_PRESETS: RatioPreset[] = [
  { id: 'free', label: '自由', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '2:3', label: '2:3', ratio: 2 / 3 },
  { id: 'custom', label: '自定义', ratio: null },
];

export const CROP_FORMATS: Array<{ id: CropOutputFormat; label: string }> = [
  { id: 'jpg', label: 'JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WebP' },
];

export const CROP_STAGE_LABEL: Record<CropStage, string> = {
  decode: '读取原图',
  process: '处理中',
  encode: '编码中',
};
