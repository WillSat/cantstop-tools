import { describe, expect, it } from 'vitest';
import type { ModelAssetManifest } from './assets';
import modelAssets from './modelAssets.json';
import {
  LEGACY_MODEL_CACHE_NAMES,
  MAX_OUTPUT_MEGAPIXELS,
  MAX_OUTPUT_PIXELS,
  MAX_OUTPUT_SIDE,
  MODEL_CACHE_NAME,
  MODEL_MAX_PART_BYTES,
  SUPER_RESOLUTION_MODELS,
  SUPER_RESOLUTION_MODEL_LIST,
  outputLimitReason,
  outputSize,
} from './models';

const manifest = modelAssets as ModelAssetManifest;

describe('output size and limits', () => {
  it('scales dimensions', () => {
    expect(outputSize(100, 50, 2)).toEqual({ width: 200, height: 100 });
    expect(outputSize(100, 50, 4)).toEqual({ width: 400, height: 200 });
  });

  it('allows results at the limits and rejects anything past them', () => {
    expect(MAX_OUTPUT_SIDE).toBe(8192);
    expect(MAX_OUTPUT_PIXELS).toBe(16_777_216);
    expect(MAX_OUTPUT_MEGAPIXELS).toBe(16);
    expect(outputLimitReason({ width: 0, height: 0 })).toBeNull();
    expect(outputLimitReason({ width: 8192, height: 2048 })).toBeNull();
    expect(outputLimitReason({ width: 4096, height: 4096 })).toBeNull();
    expect(outputLimitReason({ width: 8193, height: 1 })).toBe('side');
    expect(outputLimitReason({ width: 1, height: 8193 })).toBe('side');
    expect(outputLimitReason({ width: 4097, height: 4096 })).toBe('pixels');
    // Side limit is checked first when both are exceeded.
    expect(outputLimitReason({ width: 9000, height: 9000 })).toBe('side');
  });
});

describe('super-resolution model metadata', () => {
  it('anchors each model to the committed asset manifest', () => {
    expect(SUPER_RESOLUTION_MODEL_LIST.map((model) => model.id)).toEqual(['photo', 'anime']);
    for (const model of SUPER_RESOLUTION_MODEL_LIST) {
      const asset = manifest.models.find((entry) => entry.id === model.id);
      expect(asset).toBeDefined();
      expect(model.bytes).toBe(asset!.bytes);
      expect(model.sha256).toBe(asset!.sha256);
      expect(model.revision).toBe(asset!.revision);
      expect(model.repo).toBe(asset!.repo);
      expect(model.sourceUrl).toContain(`/${asset!.repo}/resolve/${asset!.revision}/`);
      expect(model.mirrorUrl.startsWith('https://hf-mirror.com/')).toBe(true);
      expect(model.parts).toEqual(asset!.parts);
      expect(model.parts.length).toBeGreaterThan(0);
      for (const part of model.parts) {
        expect(part.path.startsWith('/ai/models/')).toBe(true);
      }
      expect(model.label[0].length).toBeGreaterThan(0);
      expect(model.label[1].length).toBeGreaterThan(0);
      expect(model.detail[0].length).toBeGreaterThan(0);
      expect(model.detail[1].length).toBeGreaterThan(0);
      expect([2, 4]).toContain(model.scale);
    }
    expect(SUPER_RESOLUTION_MODELS.photo.scale).toBe(2);
    expect(SUPER_RESOLUTION_MODELS.anime.scale).toBe(4);
  });

  it('uses the v2 model cache and tracks legacy v1 cleanup', () => {
    expect(MODEL_CACHE_NAME).toBe('cantstop-ai-models-v2');
    expect(LEGACY_MODEL_CACHE_NAMES).toContain('cantstop-ai-models-v1');
    expect(MODEL_MAX_PART_BYTES).toBe(25 * 1024 * 1024);
  });
});
