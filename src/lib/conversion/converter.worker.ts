import type {
  ConversionStage,
  ConvertPayload,
  ProbePayload,
  WorkerRequest,
  WorkerResponse,
} from './protocol';
import { decodeImageFile, describeImageError } from '../image/decode';
import { encodeRaster } from '../image/encode';
import { preserveImageMetadata } from '../image/metadata';
import { setCurrentLanguage } from '../i18n';

interface WorkerScope {
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<WorkerRequest>) => void,
  ): void;
}

const scope = self as unknown as WorkerScope;

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('thumbnail failed'));
    reader.readAsDataURL(blob);
  });
}

async function makeThumbnail(image: ImageData, maxSize = 360): Promise<string> {
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const sourceCanvas = new OffscreenCanvas(image.width, image.height);
  const sourceContext = sourceCanvas.getContext('2d');
  if (!sourceContext) throw new Error('Canvas 2D unavailable');
  sourceContext.putImageData(image, 0, 0);

  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D unavailable');
  context.imageSmoothingQuality = 'high';
  context.drawImage(sourceCanvas, 0, 0, width, height);

  const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
  return blobToDataUrl(blob);
}

async function handleProbe(request: Extract<WorkerRequest, { kind: 'probe' }>): Promise<void> {
  const image = await decodeImageFile(request.file);
  if (!image.width || !image.height) throw new Error('image has no dimensions');
  let thumbnail: string | null = null;
  try {
    thumbnail = await makeThumbnail(image);
  } catch {
    thumbnail = null;
  }
  const payload: ProbePayload = { width: image.width, height: image.height, thumbnail };
  scope.postMessage({ id: request.id, kind: 'probe-result', ...payload });
}

async function handleConvert(request: Extract<WorkerRequest, { kind: 'convert' }>): Promise<void> {
  const stage = (value: ConversionStage) =>
    scope.postMessage({ id: request.id, kind: 'stage', stage: value });

  stage('decoding');
  await nextTick();
  const image = await decodeImageFile(request.file);

  stage('encoding');
  await nextTick();
  let encoded = await encodeRaster(image, request.options);
  if (request.options.preserveMetadata) {
    encoded = {
      ...encoded,
      buffer: await preserveImageMetadata(
        request.file,
        encoded.buffer,
        request.options.format,
      ),
    };
  }

  let thumbnail: string | null = null;
  try {
    thumbnail = await makeThumbnail(image);
  } catch {
    thumbnail = null;
  }

  const payload: ConvertPayload = {
    buffer: encoded.buffer,
    mimeType: encoded.mimeType,
    width: image.width,
    height: image.height,
    thumbnail,
  };
  scope.postMessage({ id: request.id, kind: 'convert-result', ...payload }, [encoded.buffer]);
}

scope.addEventListener('message', (event) => {
  const request = event.data;
  setCurrentLanguage(request.language);
  const task = request.kind === 'probe' ? handleProbe(request) : handleConvert(request);
  task.catch((error: unknown) => {
    scope.postMessage({
      id: request.id,
      kind: 'error',
      message: describeImageError(error),
    });
  });
});
