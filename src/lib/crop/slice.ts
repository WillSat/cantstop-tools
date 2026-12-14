import { clamp } from '../utils';

export interface SliceSquare {
  x: number;
  y: number;
  size: number;
}

export interface SliceCropPlan {
  /** Side length of the exported square (a multiple of the grid so pieces are exact squares). */
  side: number;
  /** Offset from the selection origin to the centre-aligned export square. */
  offset: number;
  /** Crop rectangle in source pixels. */
  crop: { x: number; y: number; width: number; height: number };
}

export interface SlicePieceRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Keyboard arrow steps (source pixels); hold Shift for the large step. */
export const SLICE_KEY_STEP = 1;
export const SLICE_KEY_STEP_LARGE = 10;
/** Smallest selectable square; also the minimum resize size. */
export const MIN_SLICE_SIZE = 32;

function safeDimension(value: number): number {
  return Math.max(1, Math.round(Number.isFinite(value) ? value : 1));
}

/** Largest square that fits an image, centred on it. */
export function centeredSquare(width: number, height: number): SliceSquare {
  const w = safeDimension(width);
  const h = safeDimension(height);
  const size = Math.min(w, h);
  return {
    x: Math.round((w - size) / 2),
    y: Math.round((h - size) / 2),
    size,
  };
}

/** Clamps size to the image and shifts the square inside the image bounds. */
export function clampSquare(
  square: SliceSquare,
  width: number,
  height: number,
  minSize: number = MIN_SLICE_SIZE,
): SliceSquare {
  const w = safeDimension(width);
  const h = safeDimension(height);
  const maxSize = Math.min(w, h);
  const lower = Math.min(Math.max(1, Math.round(minSize)), maxSize);
  const size = clamp(
    Math.round(Number.isFinite(square.size) ? square.size : lower),
    lower,
    maxSize,
  );
  return {
    x: clamp(Math.round(Number.isFinite(square.x) ? square.x : 0), 0, w - size),
    y: clamp(Math.round(Number.isFinite(square.y) ? square.y : 0), 0, h - size),
    size,
  };
}

/** Moves the square by a pixel delta, keeping it inside the image. */
export function moveSquareBy(
  square: SliceSquare,
  dx: number,
  dy: number,
  width: number,
  height: number,
): SliceSquare {
  const current = clampSquare(square, width, height);
  return clampSquare({ x: current.x + dx, y: current.y + dy, size: current.size }, width, height);
}

/** Places the square at an absolute top-left position, clamped to the image. */
export function setSquarePosition(
  square: SliceSquare,
  x: number,
  y: number,
  width: number,
  height: number,
): SliceSquare {
  const current = clampSquare(square, width, height);
  return clampSquare({ x, y, size: current.size }, width, height);
}

/**
 * Resizes the square while keeping its top-left corner anchored (the same
 * model as dragging the bottom-right handle) so it stays inside the image.
 */
export function resizeSquare(
  square: SliceSquare,
  delta: number,
  width: number,
  height: number,
  minSize: number = MIN_SLICE_SIZE,
): SliceSquare {
  const current = clampSquare(square, width, height, minSize);
  const maxSize = Math.min(safeDimension(width) - current.x, safeDimension(height) - current.y);
  const lower = Math.min(Math.max(1, Math.round(minSize)), maxSize);
  const size = clamp(Math.round(current.size + delta), lower, maxSize);
  return { ...current, size };
}

/** Resizes to an absolute side length, anchored at the top-left corner. */
export function setSquareSize(
  square: SliceSquare,
  size: number,
  width: number,
  height: number,
  minSize: number = MIN_SLICE_SIZE,
): SliceSquare {
  const current = clampSquare(square, width, height, minSize);
  return resizeSquare(current, Math.round(size) - current.size, width, height, minSize);
}

/**
 * Keyboard interaction for the square: arrow keys move it (1 px, or 10 px with
 * Shift); when `mode` is `resize`, Right/Down grow the square and Left/Up
 * shrink it from its anchored top-left corner. Home/End jump to min/max size.
 */
export function adjustSquareByKey(
  square: SliceSquare,
  key: string,
  width: number,
  height: number,
  mode: 'move' | 'resize',
  largeStep = false,
): SliceSquare | null {
  const step = largeStep ? SLICE_KEY_STEP_LARGE : SLICE_KEY_STEP;
  if (mode === 'move') {
    switch (key) {
      case 'ArrowLeft':
        return moveSquareBy(square, -step, 0, width, height);
      case 'ArrowRight':
        return moveSquareBy(square, step, 0, width, height);
      case 'ArrowUp':
        return moveSquareBy(square, 0, -step, width, height);
      case 'ArrowDown':
        return moveSquareBy(square, 0, step, width, height);
      default:
        return null;
    }
  }
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return resizeSquare(square, step, width, height);
    case 'ArrowLeft':
    case 'ArrowUp':
      return resizeSquare(square, -step, width, height);
    case 'Home':
      return setSquareSize(square, MIN_SLICE_SIZE, width, height);
    case 'End':
      return setSquareSize(square, Math.min(width - square.x, height - square.y), width, height);
    default:
      return null;
  }
}

/**
 * Converts the selection into the square crop that is actually exported: the
 * side is rounded down to a multiple of the grid so every piece is identical.
 */
export function planSliceCrop(square: SliceSquare, grid: number): SliceCropPlan {
  const safeGrid = Math.max(1, Math.round(grid) || 1);
  const selected = Math.max(1, Math.round(square.size));
  const side = Math.max(safeGrid, Math.floor(selected / safeGrid) * safeGrid);
  const offset = Math.max(0, Math.floor((selected - side) / 2));
  return {
    side,
    offset,
    crop: {
      x: Math.round(square.x + offset),
      y: Math.round(square.y + offset),
      width: side,
      height: side,
    },
  };
}

/** Rectangle of one piece (row-major index) inside the exported square. */
export function slicePieceRect(index: number, grid: number, side: number): SlicePieceRect {
  const safeGrid = Math.max(1, Math.round(grid) || 1);
  const row = Math.floor(index / safeGrid);
  const column = index % safeGrid;
  const x0 = Math.round((column * side) / safeGrid);
  const x1 = Math.round(((column + 1) * side) / safeGrid);
  const y0 = Math.round((row * side) / safeGrid);
  const y1 = Math.round(((row + 1) * side) / safeGrid);
  return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
}
