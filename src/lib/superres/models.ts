export type SuperResolutionModelId = 'photo' | 'anime';

export interface SuperResolutionModel {
  id: SuperResolutionModelId;
  label: readonly [english: string, chinese: string];
  detail: readonly [english: string, chinese: string];
  scale: 2 | 4;
  bytes: number;
  sha256: string;
  url: string;
  /** Core tile size in source pixels. */
  tile: number;
  /** Extra context around each tile, in source pixels. */
  context: number;
}

const X2PLUS_REVISION = '8166b63ed4baafea3c2867a01050c6af919527d7';
const ANIME6B_REVISION = 'c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96';

export const SUPER_RESOLUTION_MODELS: Record<SuperResolutionModelId, SuperResolutionModel> = {
  photo: {
    id: 'photo',
    label: ['Photo 2×', '照片 2×'],
    detail: ['Real-ESRGAN x2plus · FP16', 'Real-ESRGAN x2plus · FP16'],
    scale: 2,
    bytes: 33771615,
    sha256: '382dc047b478d71200ff76e9fdb920953106a8ac63380ca7370aba357c44cc5f',
    url: `https://huggingface.co/skillsafe-ai/realesrgan-x2plus/resolve/${X2PLUS_REVISION}/model_fp16.onnx`,
    tile: 256,
    context: 24,
  },
  anime: {
    id: 'anime',
    label: ['Anime 4×', '动漫 4×'],
    detail: ['Real-ESRGAN anime 6B · FP16 · native 4×', 'Real-ESRGAN anime 6B · FP16 · 原生 4×'],
    scale: 4,
    bytes: 9031567,
    sha256: '1777c7dffecdf356c234e3387d456a196ed9b72f9f14ed96bc097b9798b7ddbf',
    url: `https://huggingface.co/skillsafe-ai/realesrgan-x4plus-anime-6b/resolve/${ANIME6B_REVISION}/model_fp16.onnx`,
    tile: 256,
    context: 16,
  },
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
export const REAL_ESRGAN_LICENSE_URL = `${REAL_ESRGAN_URL}/blob/master/LICENSE`;
export const MODEL_CACHE_NAME = 'cantstop-ai-models-v1';
