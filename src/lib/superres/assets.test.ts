// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import modelAssets from './modelAssets.json';
import {
  ASSET_CHUNK_BYTES,
  MAX_ASSET_PART_BYTES,
  assetUrl,
  concatChunks,
  planPartRanges,
  toArrayBuffer,
  validateModelAssetEntry,
  validateModelAssetManifest,
  type ModelAssetEntry,
  type ModelAssetManifest,
} from './assets';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const manifest = modelAssets as ModelAssetManifest;

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function validLargeEntry(overrides: Partial<ModelAssetEntry> = {}): ModelAssetEntry {
  const part1 = {
    path: '/ai/models/repo/rev/model_fp16.onnx.part-001',
    bytes: ASSET_CHUNK_BYTES,
    sha256: 'a'.repeat(64),
  };
  const part2 = {
    path: '/ai/models/repo/rev/model_fp16.onnx.part-002',
    bytes: ASSET_CHUNK_BYTES,
    sha256: 'b'.repeat(64),
  };
  const part3 = {
    path: '/ai/models/repo/rev/model_fp16.onnx.part-003',
    bytes: 217_183,
    sha256: 'c'.repeat(64),
  };
  return {
    id: 'photo',
    repo: 'skillsafe-ai/realesrgan-x2plus',
    revision: 'rev',
    file: 'model_fp16.onnx',
    bytes: ASSET_CHUNK_BYTES * 2 + 217_183,
    sha256: 'd'.repeat(64),
    sourceUrl: 'https://huggingface.co/example/repo/resolve/rev/model_fp16.onnx',
    mirrorUrl: 'https://hf-mirror.com/example/repo/resolve/rev/model_fp16.onnx',
    parts: [part1, part2, part3],
    ...overrides,
  };
}

describe('asset chunk helpers', () => {
  it('plans chunk ranges without exceeding the chunk size', () => {
    expect(planPartRanges(0, 10)).toEqual([]);
    expect(planPartRanges(10, 10)).toEqual([{ offset: 0, length: 10 }]);
    expect(planPartRanges(25, 10)).toEqual([
      { offset: 0, length: 10 },
      { offset: 10, length: 10 },
      { offset: 20, length: 5 },
    ]);
    const ranges = planPartRanges(33_771_615, ASSET_CHUNK_BYTES);
    expect(ranges).toHaveLength(3);
    expect(ranges.reduce((sum, range) => sum + range.length, 0)).toBe(33_771_615);
    for (const range of ranges) expect(range.length).toBeLessThan(MAX_ASSET_PART_BYTES);
  });

  it('rejects invalid ranges', () => {
    expect(() => planPartRanges(-1, 10)).toThrow();
    expect(() => planPartRanges(10, 0)).toThrow();
    expect(() => planPartRanges(10.5, 10)).toThrow();
  });

  it('concatenates chunks and validates the expected total', () => {
    const a = Uint8Array.from([1, 2, 3]);
    const b = Uint8Array.from([4, 5]);
    const joined = concatChunks([a, b], 5);
    expect(Array.from(joined)).toEqual([1, 2, 3, 4, 5]);
    expect(concatChunks([a], 3)).toBe(a);
    expect(() => concatChunks([a, b], 4)).toThrow(/Expected 4 bytes/);
  });

  it('copies views into owned ArrayBuffers', () => {
    const backing = Uint8Array.from([9, 8, 7, 6, 5]);
    const view = backing.subarray(1, 4);
    const buffer = toArrayBuffer(view);
    expect(Array.from(new Uint8Array(buffer))).toEqual([8, 7, 6]);
    expect(view.buffer).not.toBe(buffer);
    // Full-buffer views are passed through without copying.
    const whole = Uint8Array.from([1, 2]);
    expect(toArrayBuffer(whole)).toBe(whole.buffer);
  });

  it('resolves root-relative asset paths against the current origin', () => {
    expect(assetUrl('/ai/models/x/y')).toMatch(/^https?:\/\/[^/]+\/ai\/models\/x\/y$/);
    expect(assetUrl('https://example.test/a')).toBe('https://example.test/a');
  });
});

describe('model asset manifest validation', () => {
  it('accepts a well-formed multi-part entry', () => {
    expect(validateModelAssetEntry(validLargeEntry())).toEqual([]);
  });

  it('rejects files over 25 MiB that were not split', () => {
    const entry = validLargeEntry({
      parts: [
        {
          path: '/ai/models/repo/rev/model_fp16.onnx',
          bytes: MAX_ASSET_PART_BYTES + 1,
          sha256: 'a'.repeat(64),
        },
      ],
    });
    const errors = validateModelAssetEntry(entry);
    expect(errors.some((error) => error.includes('not under 25 MiB'))).toBe(true);
    expect(errors.some((error) => error.includes('must be split'))).toBe(true);
  });

  it('rejects a chunk that is 25 MiB or larger', () => {
    const entry = validLargeEntry();
    entry.parts[0].bytes = MAX_ASSET_PART_BYTES;
    entry.bytes += MAX_ASSET_PART_BYTES - ASSET_CHUNK_BYTES;
    const errors = validateModelAssetEntry(entry);
    expect(errors.some((error) => error.includes('not under 25 MiB'))).toBe(true);
  });

  it('rejects mismatched sizes, bad digests and traversal paths', () => {
    const entry = validLargeEntry({ bytes: 123 });
    entry.parts[1].sha256 = 'nope';
    entry.parts[2].path = '/ai/models/../escape';
    const errors = validateModelAssetEntry(entry);
    expect(errors.some((error) => error.includes('sum to'))).toBe(true);
    expect(errors.some((error) => error.includes('invalid SHA-256'))).toBe(true);
    expect(errors.some((error) => error.includes('".."'))).toBe(true);
  });

  it('rejects splitting a model that fits under 25 MiB', () => {
    const entry = validLargeEntry({
      bytes: 100,
      parts: [
        { path: '/ai/models/repo/rev/model_fp16.onnx.part-001', bytes: 60, sha256: 'a'.repeat(64) },
        { path: '/ai/models/repo/rev/model_fp16.onnx.part-002', bytes: 40, sha256: 'b'.repeat(64) },
      ],
    });
    expect(
      validateModelAssetEntry(entry).some((error) => error.includes('should not be split')),
    ).toBe(true);
  });

  it('validates the committed manifest structure', () => {
    expect(validateModelAssetManifest(manifest)).toEqual([]);
    expect(manifest.chunkBytes).toBe(ASSET_CHUNK_BYTES);
    expect(manifest.maxPartBytes).toBe(MAX_ASSET_PART_BYTES);
    const ids = manifest.models.map((model) => model.id).sort();
    expect(ids).toEqual(['anime', 'photo']);
  });
});

describe('committed model assets', () => {
  it('keeps the photo model split into <25 MiB chunks and the anime model whole', () => {
    const photo = manifest.models.find((model) => model.id === 'photo');
    const anime = manifest.models.find((model) => model.id === 'anime');
    expect(photo).toBeDefined();
    expect(anime).toBeDefined();
    expect(photo!.bytes).toBeGreaterThan(MAX_ASSET_PART_BYTES);
    expect(photo!.parts.length).toBeGreaterThan(1);
    expect(anime!.bytes).toBeLessThan(MAX_ASSET_PART_BYTES);
    expect(anime!.parts).toHaveLength(1);
    for (const model of manifest.models) {
      for (const part of model.parts) {
        expect(part.bytes).toBeGreaterThan(0);
        expect(part.bytes).toBeLessThan(MAX_ASSET_PART_BYTES);
      }
    }
  });

  it('verifies every chunk digest and the reassembled full-model SHA-256', () => {
    for (const model of manifest.models) {
      const fullHash = createHash('sha256');
      let total = 0;
      for (const part of model.parts) {
        const filePath = join(ROOT, 'public', part.path.replace(/^\//, ''));
        const bytes = readFileSync(filePath);
        expect(bytes.byteLength).toBe(part.bytes);
        expect(sha256(bytes)).toBe(part.sha256);
        fullHash.update(bytes);
        total += bytes.byteLength;
      }
      expect(total).toBe(model.bytes);
      expect(fullHash.digest('hex')).toBe(model.sha256);
    }
  });
});
