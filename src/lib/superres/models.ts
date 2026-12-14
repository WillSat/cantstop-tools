import modelAssets from './modelAssets.json';
import {
  MAX_ASSET_PART_BYTES,
  type ModelAssetEntry,
  type ModelAssetManifest,
  type ModelAssetPart,
} from './assets';

export type SuperResolutionModelId = 'photo' | 'anime';

export interface SuperResolutionModel {
  id: SuperResolutionModelId;
  label: readonly [english: string, chinese: string];
  detail: readonly [english: string, chinese: string];
  scale: 2 | 4;
  bytes: number;
  sha256: string;
  repo: string;
  revision: string;
  file: string;
  /** Canonical Hugging Face source URL (credits / provenance). */
  sourceUrl: string;
  /** hf-mirror.com equivalent used by scripts/fetch-ai-models.mjs. */
  mirrorUrl: string;
  /** Self-hosted chunks under `/ai/models/...`; verified before assembly. */
  parts: readonly ModelAssetPart[];
  /** Core tile size in source pixels. */
  tile: number;
  /** Extra context around each tile, in source pixels. */
  context: number;
}

const X2PLUS_REVISION = '8166b63ed4baafea3c2867a01050c6af919527d7';
const ANIME6B_REVISION = 'c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96';

/**
 * Asset layout and digests are generated from the verified downloads by
 * `scripts/fetch-ai-models.mjs` and committed as `modelAssets.json`.
 */
const assetManifest = modelAssets as ModelAssetManifest;

function assetFor(id: SuperResolutionModelId): ModelAssetEntry {
  const entry = assetManifest.models.find((candidate) => candidate.id === id);
  if (!entry) {
    throw new Error(
      `Missing self-hosted model asset metadata for "${id}". Run node scripts/fetch-ai-models.mjs.`,
    );
  }
  return entry;
}

const MODEL_UI: Record<
  SuperResolutionModelId,
  Pick<SuperResolutionModel, 'label' | 'detail' | 'scale' | 'tile' | 'context'>
> = {
  photo: {
    label: ['Photo 2×', '照片 2×'],
    detail: ['Real-ESRGAN x2plus · FP16', 'Real-ESRGAN x2plus · FP16'],
    scale: 2,
    tile: 256,
    context: 24,
  },
  anime: {
    label: ['Anime 4×', '动漫 4×'],
    detail: ['Real-ESRGAN anime 6B · FP16 · native 4×', 'Real-ESRGAN anime 6B · FP16 · native 4×'],
    scale: 4,
    tile: 256,
    context: 16,
  },
};

function buildModel(id: SuperResolutionModelId): SuperResolutionModel {
  const asset = assetFor(id);
  if (asset.revision !== (id === 'photo' ? X2PLUS_REVISION : ANIME6B_REVISION)) {
    throw new Error(
      `Model asset revision mismatch for "${id}": expected ${
        id === 'photo' ? X2PLUS_REVISION : ANIME6B_REVISION
      }, found ${asset.revision}.`,
    );
  }
  return {
    id,
    ...MODEL_UI[id],
    bytes: asset.bytes,
    sha256: asset.sha256,
    repo: asset.repo,
    revision: asset.revision,
    file: asset.file,
    sourceUrl: asset.sourceUrl,
    mirrorUrl: asset.mirrorUrl,
    parts: asset.parts.map((part) => ({ ...part })),
  };
}

export const SUPER_RESOLUTION_MODELS: Record<SuperResolutionModelId, SuperResolutionModel> = {
  photo: buildModel('photo'),
  anime: buildModel('anime'),
};

export const SUPER_RESOLUTION_MODEL_LIST = [
  SUPER_RESOLUTION_MODELS.photo,
  SUPER_RESOLUTION_MODELS.anime,
] as const;

/** Keep the result inside a range that a browser canvas can encode reliably. */
export const MAX_OUTPUT_PIXELS = 16_777_216;
export const MAX_OUTPUT_MEGAPIXELS = Math.floor(MAX_OUTPUT_PIXELS / 1_000_000);
export const MAX_OUTPUT_SIDE = 8192;

export interface OutputSize {
  width: number;
  height: number;
}

export function outputSize(width: number, height: number, scale: number): OutputSize {
  return { width: width * scale, height: height * scale };
}

export type OutputLimitReason = 'side' | 'pixels' | null;

export function outputLimitReason({ width, height }: OutputSize): OutputLimitReason {
  if (!width || !height) return null;
  if (width > MAX_OUTPUT_SIDE || height > MAX_OUTPUT_SIDE) return 'side';
  if (width * height > MAX_OUTPUT_PIXELS) return 'pixels';
  return null;
}

export const REAL_ESRGAN_URL = 'https://github.com/xinntao/Real-ESRGAN';
export const ONNX_RUNTIME_WEB_URL = 'https://onnxruntime.ai/docs/tutorials/web/';
export const ONNX_RUNTIME_GITHUB_URL = 'https://github.com/microsoft/onnxruntime';
export const REAL_ESRGAN_LICENSE_URL = `${REAL_ESRGAN_URL}/blob/master/LICENSE`;

/** Cache Storage bucket for verified self-hosted model parts. */
export const MODEL_CACHE_NAME = 'cantstop-ai-models-v2';
/** Older full-model cache entries; cleaned up automatically. */
export const LEGACY_MODEL_CACHE_NAMES = ['cantstop-ai-models-v1'] as const;
/** Documentation/verification copy of the chunk manifest (not fetched at runtime). */
export const MODEL_MANIFEST_PATH = '/ai/models/manifest.json';
/** Re-exported so UI copy and tests agree on the 25 MiB asset ceiling. */
export const MODEL_MAX_PART_BYTES = MAX_ASSET_PART_BYTES;
