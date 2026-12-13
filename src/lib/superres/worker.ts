import type { InferenceSession } from 'onnxruntime-web/webgpu';
import { decodeImageFile, describeImageError } from '../image/decode';
import { setCurrentLanguage, t } from '../i18n';
import {
  MAX_OUTPUT_MEGAPIXELS,
  MAX_OUTPUT_SIDE,
  SUPER_RESOLUTION_MODELS,
  outputLimitReason,
  outputSize,
  type SuperResolutionModel,
  type SuperResolutionModelId,
} from './models';
import type {
  SuperResolutionWorkerRequest,
  SuperResolutionWorkerResponse,
} from './protocol';

interface WorkerScope {
  postMessage(message: SuperResolutionWorkerResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<SuperResolutionWorkerRequest>) => void,
  ): void;
}

const scope = self as unknown as WorkerScope;

type OrtModule = typeof import('onnxruntime-web/webgpu');

/** The runtime is loaded on demand so it never enters the app bundle. */
const ORT_BASES = [
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/',
  'https://registry.npmmirror.com/onnxruntime-web/1.31.1/files/dist/',
];

let ortPromise: Promise<OrtModule> | null = null;

async function getOrt(): Promise<OrtModule> {
  if (!ortPromise) {
    ortPromise = (async () => {
      let lastError: unknown = null;
      for (const base of ORT_BASES) {
        try {
          const module = (await import(
            /* @vite-ignore */ `${base}ort.webgpu.bundle.min.mjs`
          )) as OrtModule;
          module.env.wasm.wasmPaths = base;
          module.env.wasm.numThreads = 1;
          module.env.logLevel = 'error';
          return module;
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError ?? new Error('ONNX Runtime failed to load');
    })();
    ortPromise.catch(() => {
      ortPromise = null;
    });
  }
  return ortPromise;
}

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

interface CachedImage {
  key: string;
  image: ImageData;
}

let cachedImage: CachedImage | null = null;
const sessions = new Map<SuperResolutionModelId, InferenceSession>();

function post(
  message: SuperResolutionWorkerResponse,
  transfer?: Transferable[],
): void {
  scope.postMessage(message, transfer);
}

function imageKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

async function getImage(file: File): Promise<ImageData> {
  const key = imageKey(file);
  if (cachedImage?.key === key) return cachedImage.image;
  const image = await decodeImageFile(file);
  if (!image.width || !image.height) throw new Error('image has no dimensions');
  cachedImage = { key, image };
  return image;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('thumbnail failed'));
    reader.readAsDataURL(blob);
  });
}

async function makeThumbnail(image: ImageData, maxSide = 640): Promise<string | null> {
  try {
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const source = new OffscreenCanvas(image.width, image.height);
    const sourceContext = source.getContext('2d');
    if (!sourceContext) return null;
    sourceContext.putImageData(image, 0, 0);

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.84 });
    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
}

interface TilePlan {
  coreX: number;
  coreY: number;
  coreWidth: number;
  coreHeight: number;
  sourceX: number;
  sourceY: number;
  inputWidth: number;
  inputHeight: number;
}

function planTiles(
  width: number,
  height: number,
  model: SuperResolutionModel,
): TilePlan[] {
  const tiles: TilePlan[] = [];
  for (let coreY = 0; coreY < height; coreY += model.tile) {
    for (let coreX = 0; coreX < width; coreX += model.tile) {
      const coreWidth = Math.min(model.tile, width - coreX);
      const coreHeight = Math.min(model.tile, height - coreY);

      const sourceX = Math.max(0, coreX - model.context);
      const sourceY = Math.max(0, coreY - model.context);
      const sourceWidth =
        Math.min(width, coreX + coreWidth + model.context) - sourceX;
      const sourceHeight =
        Math.min(height, coreY + coreHeight + model.context) - sourceY;
      // RRDBNet PixelShuffle requires even spatial dimensions.
      const inputWidth = sourceWidth + (sourceWidth % 2);
      const inputHeight = sourceHeight + (sourceHeight % 2);
      tiles.push({
        coreX,
        coreY,
        coreWidth,
        coreHeight,
        sourceX,
        sourceY,
        inputWidth,
        inputHeight,
      });
    }
  }
  return tiles;
}

function tileInput(image: ImageData, plan: TilePlan): Float32Array {
  const { sourceX, sourceY, inputWidth, inputHeight } = plan;
  const sourceWidth = Math.min(inputWidth, image.width - sourceX);
  const sourceHeight = Math.min(inputHeight, image.height - sourceY);
  const planeSize = inputWidth * inputHeight;
  const input = new Float32Array(planeSize * 3);
  const rgba = image.data;

  for (let y = 0; y < inputHeight; y += 1) {
    const sourceRow = sourceY + Math.min(y, sourceHeight - 1);
    const rowOffset = sourceRow * image.width;
    for (let x = 0; x < inputWidth; x += 1) {
      const sourceColumn = sourceX + Math.min(x, sourceWidth - 1);
      const pixel = (rowOffset + sourceColumn) * 4;
      const index = y * inputWidth + x;
      input[index] = rgba[pixel] / 255;
      input[planeSize + index] = rgba[pixel + 1] / 255;
      input[planeSize * 2 + index] = rgba[pixel + 2] / 255;
    }
  }
  return input;
}

function hasAlpha(image: ImageData): boolean {
  for (let i = 3; i < image.data.length; i += 4) {
    if (image.data[i] !== 255) return true;
  }
  return false;
}

async function scaleAlpha(
  image: ImageData,
  width: number,
  height: number,
): Promise<Uint8ClampedArray> {
  const alpha = new ImageData(image.width, image.height);
  for (let i = 0; i < image.data.length; i += 4) {
    alpha.data[i] = 255;
    alpha.data[i + 1] = 255;
    alpha.data[i + 2] = 255;
    alpha.data[i + 3] = image.data[i + 3];
  }

  const source = new OffscreenCanvas(image.width, image.height);
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw new Error('Canvas 2D unavailable');
  sourceContext.putImageData(alpha, 0, 0);

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas 2D unavailable');
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  const scaled = context.getImageData(0, 0, width, height).data;
  const output = new Uint8ClampedArray(width * height);
  for (let i = 0; i < output.length; i += 1) output[i] = scaled[i * 4 + 3];
  return output;
}

async function runTiles(
  requestId: number,
  ort: OrtModule,
  session: InferenceSession,
  model: SuperResolutionModel,
  image: ImageData,
  onProgress: (done: number, total: number) => void,
): Promise<{ data: Uint8ClampedArray; width: number; height: number }> {
  const { width: outputWidth, height: outputHeight } = outputSize(
    image.width,
    image.height,
    model.scale,
  );
  const tiles = planTiles(image.width, image.height, model);
  const output = new Uint8ClampedArray(outputWidth * outputHeight * 4);
  const alpha = hasAlpha(image)
    ? await scaleAlpha(image, outputWidth, outputHeight)
    : null;
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const total = tiles.length;

  post({ id: requestId, kind: 'stage', stage: 'process', tileDone: 0, tileTotal: total });

  for (let tileIndex = 0; tileIndex < tiles.length; tileIndex += 1) {
    const plan = tiles[tileIndex];
    const input = tileInput(image, plan);
    const tensor = new ort.Tensor('float32', input, [
      1,
      3,
      plan.inputHeight,
      plan.inputWidth,
    ]);
    const result = await session.run({ [inputName]: tensor });
    const outputTensor = result[outputName];
    if (!outputTensor) throw new Error('The model returned no output');
    const dims = outputTensor.dims as readonly number[];
    const tileWidth = dims[dims.length - 1];
    const tileHeight = dims[dims.length - 2];
    const expectedWidth = plan.inputWidth * model.scale;
    const expectedHeight = plan.inputHeight * model.scale;
    if (tileWidth !== expectedWidth || tileHeight !== expectedHeight) {
      throw new Error('Unexpected model output dimensions');
    }
    const data = outputTensor.data as Float32Array;
    const planeSize = tileWidth * tileHeight;
    const left = (plan.coreX - plan.sourceX) * model.scale;
    const top = (plan.coreY - plan.sourceY) * model.scale;
    const copyWidth = plan.coreWidth * model.scale;
    const copyHeight = plan.coreHeight * model.scale;
    const destinationX = plan.coreX * model.scale;
    const destinationY = plan.coreY * model.scale;

    for (let y = 0; y < copyHeight; y += 1) {
      const sourceRow = top + y;
      const destinationRow = (destinationY + y) * outputWidth + destinationX;
      for (let x = 0; x < copyWidth; x += 1) {
        const sourceIndex = sourceRow * tileWidth + left + x;
        const destinationIndex = (destinationRow + x) * 4;
        output[destinationIndex] = data[sourceIndex] * 255;
        output[destinationIndex + 1] = data[planeSize + sourceIndex] * 255;
        output[destinationIndex + 2] = data[planeSize * 2 + sourceIndex] * 255;
        output[destinationIndex + 3] = alpha
          ? alpha[(destinationY + y) * outputWidth + destinationX + x]
          : 255;
      }
    }

    onProgress(tileIndex + 1, total);
    await nextTick();
  }

  return { data: output, width: outputWidth, height: outputHeight };
}

async function encodePng(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');
  context.putImageData(new ImageData(data as unknown as ImageDataArray, width, height), 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}

async function handleProbe(
  request: Extract<SuperResolutionWorkerRequest, { kind: 'probe' }>,
): Promise<void> {
  const image = await getImage(request.file);
  const thumbnail = await makeThumbnail(image);
  post({
    id: request.id,
    kind: 'probe-result',
    width: image.width,
    height: image.height,
    thumbnail,
  });
}

async function handleLoadModel(
  request: Extract<SuperResolutionWorkerRequest, { kind: 'load-model' }>,
): Promise<void> {
  post({ id: request.id, kind: 'stage', stage: 'initialize' });
  if (!sessions.has(request.modelId)) {
    const ort = await getOrt();
    const session = await ort.InferenceSession.create(request.buffer, {
      executionProviders: ['webgpu'],
      graphOptimizationLevel: 'all',
    });
    sessions.set(request.modelId, session);
  }
  post({ id: request.id, kind: 'model-ready', modelId: request.modelId });
}

async function handleUpscale(
  request: Extract<SuperResolutionWorkerRequest, { kind: 'upscale' }>,
): Promise<void> {
  const model = SUPER_RESOLUTION_MODELS[request.modelId];
  const session = sessions.get(request.modelId);
  if (!session) throw new Error('The model is not loaded');
  const ort = await getOrt();
  const image = await getImage(request.file);
  const limit = outputLimitReason(
    outputSize(image.width, image.height, model.scale),
  );
  if (limit === 'side') {
    throw new Error(
      t(
        `The result would exceed ${MAX_OUTPUT_SIDE} px on one side. Crop the image first.`,
        `结果单边超过 ${MAX_OUTPUT_SIDE} px，请先裁剪图片。`,
      ),
    );
  }
  if (limit === 'pixels') {
    throw new Error(
      t(
        `The result would exceed ${MAX_OUTPUT_MEGAPIXELS} MP. Crop the image first.`,
        `结果超过 ${MAX_OUTPUT_MEGAPIXELS * 100} 万像素，请先裁剪图片。`,
      ),
    );
  }

  const output = await runTiles(
    request.id,
    ort,
    session,
    model,
    image,
    (done, total) => post({ id: request.id, kind: 'progress', stage: 'process', done, total }),
  );
  post({ id: request.id, kind: 'stage', stage: 'encode' });
  await nextTick();
  const blob = await encodePng(output.data, output.width, output.height);
  post(
    { id: request.id, kind: 'result', blob, width: output.width, height: output.height },
  );
}

function describeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (/no available backend|webgpu|web gpu|adapter|device lost|gpu/i.test(raw)) {
    return t(
      'The inference engine could not start. Use a recent Chrome or Edge with hardware acceleration enabled, and check that ONNX Runtime can be loaded.',
      '推理引擎无法启动。请使用较新的 Chrome / Edge，并确认已开启硬件加速、可以加载 ONNX Runtime。',
    );
  }
  if (/failed to fetch|dynamically imported|networkerror|load failed/i.test(raw)) {
    return t(
      'Could not load the AI runtime. Check your connection and try again.',
      'AI 推理引擎加载失败，请检查网络后重试。',
    );
  }
  if (/OrtRun|failed to call|invalid dimensions|invalid input shape|input shape/i.test(raw)) {
    return t(
      'This model rejected the image dimensions. Try another model or a smaller image.',
      '模型不接受当前图片尺寸，请换一个模型或使用更小的图片。',
    );
  }
  if (/out of memory|allocation|memory limit|too large|array buffer allocation/i.test(raw)) {
    return t(
      'The browser ran out of memory. Try a smaller image or the 2× model.',
      '浏览器内存不足。请换一张更小的图片，或改用 2× 模型。',
    );
  }
  return describeImageError(error);
}

function handleRequest(request: SuperResolutionWorkerRequest): Promise<void> {
  if (request.kind === 'probe') return handleProbe(request);
  if (request.kind === 'load-model') return handleLoadModel(request);
  return handleUpscale(request);
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  setCurrentLanguage(request.language);
  void handleRequest(request).catch((error: unknown) => {
    post({ id: request.id, kind: 'error', message: describeError(error) });
  });
});
