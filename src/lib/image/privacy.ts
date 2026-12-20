export interface Point {
  x: number;
  y: number;
}
export interface Region extends Point {
  width: number;
  height: number;
}
export interface Mask extends Region {
  mode: 'cover' | 'mosaic' | 'blur';
  color: string;
  size: number;
}

export function region(a: Point, b: Point): Region {
  const x = Math.floor(Math.min(a.x, b.x)),
    y = Math.floor(Math.min(a.y, b.y));
  return {
    x,
    y,
    width: Math.ceil(Math.max(a.x, b.x)) - x,
    height: Math.ceil(Math.max(a.y, b.y)) - y,
  };
}

// Each edit samples the flattened result so an overlapping blur never reads
// original pixels underneath an opaque cover.
export function renderMasks(canvas: HTMLCanvasElement, source: ImageData, masks: Mask[]) {
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(source, 0, 0);
  const sample = document.createElement('canvas');
  for (const { x, y, width, height, mode, color, size } of masks) {
    if (mode === 'cover') {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, width, height);
      continue;
    }
    sample.width = Math.max(1, Math.round(width / size));
    sample.height = Math.max(1, Math.round(height / size));
    const small = sample.getContext('2d')!;
    small.imageSmoothingQuality = 'high';
    small.drawImage(canvas, x, y, width, height, 0, 0, sample.width, sample.height);
    ctx.save();
    ctx.clearRect(x, y, width, height);
    ctx.imageSmoothingEnabled = mode === 'blur';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sample, x, y, width, height);
    ctx.restore();
  }
}
