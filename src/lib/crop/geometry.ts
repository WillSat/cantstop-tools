import { t } from '../i18n';

export interface Point {
  x: number;
  y: number;
}

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CropMode = 'ratio' | 'pixel' | 'calibration';
export type CropStage = 'decode' | 'process' | 'encode';

export type Handle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const MIN_CROP_DISPLAY_PX = 28;
export const MAX_OUTPUT_SIDE = 8192;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function defaultCrop(inset = 0.06): CropRect {
  return { x: inset, y: inset, w: 1 - inset * 2, h: 1 - inset * 2 };
}

export function cornersFromRect(rect: CropRect): [Point, Point, Point, Point] {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ];
}

export function rectFromCorners(corners: Point[]): CropRect {
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function cropPixelSize(
  rect: CropRect,
  sourceWidth: number,
  sourceHeight: number,
): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(rect.w * sourceWidth)),
    height: Math.max(1, Math.round(rect.h * sourceHeight)),
  };
}

/**
 * Fit a crop region to a pixel aspect ratio while keeping its centre.
 * The region is also clamped to the source image bounds.
 */
export function fitAspect(
  rect: CropRect,
  ratio: number | null,
  sourceWidth: number,
  sourceHeight: number,
): CropRect {
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) {
    return clampCropRect(rect);
  }

  const centerX = rect.x + rect.w / 2;
  const centerY = rect.y + rect.h / 2;
  let widthPx = rect.w * sourceWidth;
  let heightPx = rect.h * sourceHeight;

  if (widthPx / heightPx > ratio) {
    widthPx = heightPx * ratio;
  } else {
    heightPx = widthPx / ratio;
  }

  widthPx = Math.min(widthPx, sourceWidth);
  heightPx = Math.min(heightPx, sourceHeight);

  if (widthPx / heightPx > ratio) {
    widthPx = heightPx * ratio;
  } else {
    heightPx = widthPx / ratio;
  }

  const width = widthPx / sourceWidth;
  const height = heightPx / sourceHeight;
  return clampCropRect({
    x: centerX - width / 2,
    y: centerY - height / 2,
    w: width,
    h: height,
  });
}

/**
 * Fit a crop region to an aspect ratio at the largest size that fits the
 * source image, keeping the current centre. Used whenever the target aspect
 * changes, so editing width/height fields one after the other does not make
 * the crop shrink step by step.
 */
export function fitAspectMax(
  rect: CropRect,
  ratio: number | null,
  sourceWidth: number,
  sourceHeight: number,
): CropRect {
  if (!ratio || !Number.isFinite(ratio) || ratio <= 0) return clampCropRect(rect);
  const centerX = rect.x + rect.w / 2;
  const centerY = rect.y + rect.h / 2;
  const widthPx = Math.min(sourceWidth, sourceHeight * ratio);
  const heightPx = widthPx / ratio;

  const width = widthPx / sourceWidth;
  const height = heightPx / sourceHeight;
  return clampCropRect({
    x: centerX - width / 2,
    y: centerY - height / 2,
    w: width,
    h: height,
  });
}

export function clampCropRect(rect: CropRect): CropRect {
  const width = clamp(rect.w, 0.002, 1);
  const height = clamp(rect.h, 0.002, 1);
  return {
    x: clamp(rect.x, 0, 1 - width),
    y: clamp(rect.y, 0, 1 - height),
    w: width,
    h: height,
  };
}

export function clampCorner(point: Point, margin = 0.008): Point {
  return {
    x: clamp(point.x, margin, 1 - margin),
    y: clamp(point.y, margin, 1 - margin),
  };
}

export function isConvexQuad(corners: Point[]): boolean {
  if (corners.length !== 4) return false;
  let positive = 0;
  let negative = 0;
  for (let index = 0; index < 4; index += 1) {
    const a = corners[index];
    const b = corners[(index + 1) % 4];
    const c = corners[(index + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross > 1e-9) positive += 1;
    if (cross < -1e-9) negative += 1;
  }
  return positive === 4 || negative === 4;
}

export function quadArea(corners: Point[]): number {
  let area = 0;
  for (let index = 0; index < corners.length; index += 1) {
    const current = corners[index];
    const next = corners[(index + 1) % corners.length];
    area += current.x * next.y - next.x * current.y;
  }
  return Math.abs(area) / 2;
}

export function perspectiveOutputSize(
  corners: Point[],
  sourceWidth: number,
  sourceHeight: number,
): { width: number; height: number } {
  const points = corners.map((corner) => ({
    x: corner.x * sourceWidth,
    y: corner.y * sourceHeight,
  }));
  const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  const width = (distance(points[0], points[1]) + distance(points[3], points[2])) / 2;
  const height = (distance(points[0], points[3]) + distance(points[1], points[2])) / 2;
  return {
    width: clamp(Math.round(width), 1, MAX_OUTPUT_SIDE),
    height: clamp(Math.round(height), 1, MAX_OUTPUT_SIDE),
  };
}

interface DragContext {
  start: PixelRect;
  handle: Handle;
  displayWidth: number;
  displayHeight: number;
  ratio: number | null;
}

/**
 * Resize a crop rectangle using deltas measured in display pixels.
 * When `ratio` is locked, corner handles keep the opposite corner anchored;
 * edge handles resize from the opposite edge while staying centred on the
 * perpendicular axis.
 */
export function adjustCropRect(context: DragContext, dx: number, dy: number): PixelRect {
  const { start, handle, displayWidth, displayHeight, ratio } = context;
  if (handle === 'move') {
    return {
      x: clamp(start.x + dx, 0, displayWidth - start.w),
      y: clamp(start.y + dy, 0, displayHeight - start.h),
      w: start.w,
      h: start.h,
    };
  }

  if (!ratio) {
    let left = start.x;
    let top = start.y;
    let right = start.x + start.w;
    let bottom = start.y + start.h;
    if (handle.includes('w')) left = clamp(start.x + dx, 0, right - MIN_CROP_DISPLAY_PX);
    if (handle.includes('e')) {
      right = clamp(start.x + start.w + dx, left + MIN_CROP_DISPLAY_PX, displayWidth);
    }
    if (handle.includes('n')) top = clamp(start.y + dy, 0, bottom - MIN_CROP_DISPLAY_PX);
    if (handle.includes('s')) {
      bottom = clamp(start.y + start.h + dy, top + MIN_CROP_DISPLAY_PX, displayHeight);
    }
    return { x: left, y: top, w: right - left, h: bottom - top };
  }

  const minWidth = Math.max(MIN_CROP_DISPLAY_PX, MIN_CROP_DISPLAY_PX * ratio);

  if (handle === 'n' || handle === 's') {
    const centerX = start.x + start.w / 2;
    const anchorY = handle === 's' ? start.y : start.y + start.h;
    const pointerY = (handle === 's' ? start.y + start.h : start.y) + dy;
    const maxHeightByBounds = handle === 's' ? displayHeight - anchorY : anchorY;
    const maxWidthByCenter = 2 * Math.min(centerX, displayWidth - centerX);
    const maxHeight = Math.min(maxHeightByBounds, maxWidthByCenter / ratio);
    const minHeight = Math.max(MIN_CROP_DISPLAY_PX / ratio, MIN_CROP_DISPLAY_PX);
    if (maxHeight < minHeight) return { x: start.x, y: start.y, w: start.w, h: start.h };
    const height = clamp(Math.abs(pointerY - anchorY), minHeight, maxHeight);
    const width = height * ratio;
    return {
      x: centerX - width / 2,
      y: handle === 'n' ? anchorY - height : anchorY,
      w: width,
      h: height,
    };
  }

  if (handle === 'e' || handle === 'w') {
    const centerY = start.y + start.h / 2;
    const anchorX = handle === 'e' ? start.x : start.x + start.w;
    const pointerX = (handle === 'e' ? start.x + start.w : start.x) + dx;
    const maxWidthByBounds = handle === 'e' ? displayWidth - anchorX : anchorX;
    const maxHeightByCenter = 2 * Math.min(centerY, displayHeight - centerY);
    const maxWidth = Math.min(maxWidthByBounds, maxHeightByCenter * ratio);
    if (maxWidth < minWidth) return { x: start.x, y: start.y, w: start.w, h: start.h };
    const width = clamp(Math.abs(pointerX - anchorX), minWidth, maxWidth);
    return {
      x: handle === 'e' ? anchorX : anchorX - width,
      y: centerY - width / ratio / 2,
      w: width,
      h: width / ratio,
    };
  }

  const anchorX = handle.includes('e') ? start.x : start.x + start.w;
  const anchorY = handle.includes('s') ? start.y : start.y + start.h;
  const signX = handle.includes('e') ? 1 : -1;
  const signY = handle.includes('s') ? 1 : -1;
  const pointerX = (handle.includes('e') ? start.x + start.w : start.x) + dx;
  const pointerY = (handle.includes('s') ? start.y + start.h : start.y) + dy;
  const maxWidth = handle.includes('e') ? displayWidth - anchorX : anchorX;
  const maxHeight = handle.includes('s') ? displayHeight - anchorY : anchorY;
  const widthLimit = Math.min(maxWidth, maxHeight * ratio);
  if (widthLimit < minWidth) {
    return { x: start.x, y: start.y, w: start.w, h: start.h };
  }

  const desiredWidth = Math.abs(pointerX - anchorX);
  const desiredHeight = Math.abs(pointerY - anchorY);
  const widthFromWidth = desiredWidth;
  const widthFromHeight = desiredHeight * ratio;
  const candidateByWidth = { width: widthFromWidth, height: widthFromWidth / ratio };
  const candidateByHeight = { width: widthFromHeight, height: widthFromHeight / ratio };
  const cornerBy = (candidate: { width: number; height: number }) => ({
    x: anchorX + signX * candidate.width,
    y: anchorY + signY * candidate.height,
  });
  const distanceTo = (point: Point) => Math.hypot(point.x - pointerX, point.y - pointerY);
  const candidate =
    distanceTo(cornerBy(candidateByWidth)) <= distanceTo(cornerBy(candidateByHeight))
      ? candidateByWidth
      : candidateByHeight;

  const width = clamp(candidate.width, minWidth, widthLimit);
  const height = width / ratio;
  return {
    x: signX > 0 ? anchorX : anchorX - width,
    y: signY > 0 ? anchorY : anchorY - height,
    w: width,
    h: height,
  };
}

/** Homography mapping normalised destination coordinates to source pixels. */
function computeTransform(destination: Point[], source: Point[]): number[] {
  const rows: number[][] = [];
  const values: number[] = [];
  for (let index = 0; index < 4; index += 1) {
    const { x: u, y: v } = destination[index];
    const { x, y } = source[index];
    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    values.push(x);
    rows.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    values.push(y);
  }
  return solveLinearSystem(rows, values);
}

function solveLinearSystem(rows: number[][], values: number[]): number[] {
  const size = values.length;
  const matrix = rows.map((row, index) => [...row, values[index]]);

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) pivot = row;
    }
    if (Math.abs(matrix[pivot][column]) < 1e-12) {
      throw new Error(
        t(
          'Could not compute the perspective transform. Check the four corners.',
          '无法计算透视变换，请检查四个角的位置。',
        ),
      );
    }
    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];

    const divisor = matrix[column][column];
    for (let index = column; index <= size; index += 1) {
      matrix[column][index] /= divisor;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = matrix[row][column];
      if (factor === 0) continue;
      for (let index = column; index <= size; index += 1) {
        matrix[row][index] -= factor * matrix[column][index];
      }
    }
  }

  return matrix.map((row) => row[size]);
}

/**
 * Render a quadrilateral of the source image to a straight rectangle.
 * Corners are normalised (TL, TR, BR, BL) and sampled with bilinear filtering.
 */
export function warpQuadToImageData(
  source: ImageData,
  corners: Point[],
  outputWidth: number,
  outputHeight: number,
): ImageData {
  const sourcePoints = corners.map((corner) => ({
    x: corner.x * source.width,
    y: corner.y * source.height,
  }));
  const [a, b, c, d, e, f, g, h] = computeTransform(
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
    sourcePoints,
  );

  const output = new Uint8ClampedArray(outputWidth * outputHeight * 4);
  const sourceData = source.data;
  const maxX = source.width - 1;
  const maxY = source.height - 1;

  for (let y = 0; y < outputHeight; y += 1) {
    const v = (y + 0.5) / outputHeight;
    for (let x = 0; x < outputWidth; x += 1) {
      const u = (x + 0.5) / outputWidth;
      const denominator = g * u + h * v + 1;
      // Destination pixel centres map to source pixel centres: subtract the
      // half-pixel so an identity quad round-trips exactly.
      const sourceX = clamp((a * u + b * v + c) / denominator - 0.5, 0, maxX);
      const sourceY = clamp((d * u + e * v + f) / denominator - 0.5, 0, maxY);

      const x0 = Math.floor(sourceX);
      const y0 = Math.floor(sourceY);
      const x1 = Math.min(x0 + 1, maxX);
      const y1 = Math.min(y0 + 1, maxY);
      const fx = sourceX - x0;
      const fy = sourceY - y0;

      const topLeft = (y0 * source.width + x0) * 4;
      const topRight = (y0 * source.width + x1) * 4;
      const bottomLeft = (y1 * source.width + x0) * 4;
      const bottomRight = (y1 * source.width + x1) * 4;
      const target = (y * outputWidth + x) * 4;

      for (let channel = 0; channel < 4; channel += 1) {
        const top = sourceData[topLeft + channel] * (1 - fx) + sourceData[topRight + channel] * fx;
        const bottom =
          sourceData[bottomLeft + channel] * (1 - fx) + sourceData[bottomRight + channel] * fx;
        output[target + channel] = Math.round(top * (1 - fy) + bottom * fy);
      }
    }
  }

  return new ImageData(output, outputWidth, outputHeight);
}
