export interface NativePreview {
  width: number;
  height: number;
  url: string;
}

/**
 * Fast, main-thread preview for formats the browser can decode natively.
 * Returns null when the browser cannot decode the file (e.g. HEIC / JXL),
 * in which case the caller falls back to the WASM worker.
 */
export async function createNativePreview(
  file: File,
  maxSize = 360,
): Promise<NativePreview | null> {
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.8 });
    return {
      width: bitmap.width,
      height: bitmap.height,
      url: URL.createObjectURL(blob),
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}
