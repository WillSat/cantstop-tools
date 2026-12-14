// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  adjustSquareByKey,
  centeredSquare,
  clampSquare,
  MIN_SLICE_SIZE,
  moveSquareBy,
  planSliceCrop,
  resizeSquare,
  setSquarePosition,
  setSquareSize,
  slicePieceRect,
} from './slice';

describe('slice selection geometry', () => {
  it('centres the largest square that fits the image', () => {
    expect(centeredSquare(1000, 600)).toEqual({ x: 200, y: 0, size: 600 });
    expect(centeredSquare(600, 1000)).toEqual({ x: 0, y: 200, size: 600 });
    expect(centeredSquare(500, 500)).toEqual({ x: 0, y: 0, size: 500 });
  });

  it('clamps position and size inside the image', () => {
    expect(clampSquare({ x: -10, y: 900, size: 800 }, 1000, 600)).toEqual({
      x: 0,
      y: 0,
      size: 600,
    });
    expect(clampSquare({ x: 990, y: 590, size: 5 }, 1000, 600)).toEqual({
      x: 968,
      y: 568,
      size: 32,
    });
  });

  it('moves the square while keeping it in bounds', () => {
    const square = { x: 100, y: 100, size: 200 };
    expect(moveSquareBy(square, 50, -25, 1000, 800)).toEqual({ x: 150, y: 75, size: 200 });
    expect(moveSquareBy(square, 5000, 5000, 1000, 800)).toEqual({ x: 800, y: 600, size: 200 });
    expect(moveSquareBy(square, -5000, -5000, 1000, 800)).toEqual({ x: 0, y: 0, size: 200 });
  });

  it('resizes from the anchored top-left corner and respects the image edge', () => {
    const square = { x: 700, y: 500, size: 200 };
    // Only 300 x 300 px of room remains from the anchor.
    expect(resizeSquare(square, 500, 1000, 800)).toEqual({ x: 700, y: 500, size: 300 });
    expect(resizeSquare(square, -500, 1000, 800)).toEqual({
      x: 700,
      y: 500,
      size: MIN_SLICE_SIZE,
    });
    expect(resizeSquare({ x: 800, y: 600, size: 100 }, 500, 1000, 800)).toEqual({
      x: 800,
      y: 600,
      size: 200,
    });
  });

  it('sets position and size absolutely with clamping', () => {
    const square = { x: 100, y: 100, size: 200 };
    expect(setSquarePosition(square, 900, 5, 1000, 800)).toEqual({
      x: 800,
      y: 5,
      size: 200,
    });
    expect(setSquareSize(square, 400, 1000, 800)).toEqual({ x: 100, y: 100, size: 400 });
    // X=900 leaves only 100 px to the right edge, so the size is capped there.
    expect(setSquareSize({ x: 900, y: 0, size: 100 }, 400, 1000, 800)).toEqual({
      x: 900,
      y: 0,
      size: 100,
    });
  });

  it('moves and resizes with arrow keys, with Shift for 10 px steps', () => {
    const square = { x: 100, y: 100, size: 200 };
    expect(adjustSquareByKey(square, 'ArrowRight', 1000, 800, 'move')).toEqual({
      x: 101,
      y: 100,
      size: 200,
    });
    expect(adjustSquareByKey(square, 'ArrowUp', 1000, 800, 'move', true)).toEqual({
      x: 100,
      y: 90,
      size: 200,
    });
    expect(adjustSquareByKey(square, 'ArrowDown', 1000, 800, 'resize')).toEqual({
      x: 100,
      y: 100,
      size: 201,
    });
    expect(adjustSquareByKey(square, 'ArrowLeft', 1000, 800, 'resize', true)).toEqual({
      x: 100,
      y: 100,
      size: 190,
    });
    expect(adjustSquareByKey(square, 'Home', 1000, 800, 'resize')).toEqual({
      x: 100,
      y: 100,
      size: MIN_SLICE_SIZE,
    });
    expect(adjustSquareByKey(square, 'End', 1000, 800, 'resize')).toEqual({
      x: 100,
      y: 100,
      size: 700,
    });
    expect(adjustSquareByKey(square, 'Enter', 1000, 800, 'move')).toBeNull();
  });

  it('plans a centred export square whose side is a multiple of the grid', () => {
    expect(planSliceCrop({ x: 100, y: 50, size: 100 }, 3)).toEqual({
      side: 99,
      offset: 0,
      crop: { x: 100, y: 50, width: 99, height: 99 },
    });
    expect(planSliceCrop({ x: 100, y: 50, size: 101 }, 2)).toEqual({
      side: 100,
      offset: 0,
      crop: { x: 100, y: 50, width: 100, height: 100 },
    });
    // Tiny selections never shrink below one pixel per piece.
    expect(planSliceCrop({ x: 0, y: 0, size: 2 }, 3)).toEqual({
      side: 3,
      offset: 0,
      crop: { x: 0, y: 0, width: 3, height: 3 },
    });
  });

  it('splits the export square into exact, non-overlapping pieces', () => {
    for (const grid of [2, 3]) {
      const side = 900;
      const expected = side / grid;
      let area = 0;
      for (let index = 0; index < grid * grid; index += 1) {
        const rect = slicePieceRect(index, grid, side);
        expect(rect.width).toBe(expected);
        expect(rect.height).toBe(expected);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(side);
        expect(rect.y + rect.height).toBeLessThanOrEqual(side);
        area += rect.width * rect.height;
      }
      expect(area).toBe(side * side);
    }
  });

  it('always produces exact square pieces from a planned crop', () => {
    for (const grid of [2, 3]) {
      for (const selection of [32, 33, 64, 100, 101, 511, 1000]) {
        const plan = planSliceCrop({ x: 0, y: 0, size: selection }, grid);
        expect(plan.side % grid).toBe(0);
        expect(plan.crop.width).toBe(plan.crop.height);
        const pieceSide = plan.side / grid;
        const rects = Array.from({ length: grid * grid }, (_, index) =>
          slicePieceRect(index, grid, plan.side),
        );
        for (const rect of rects) {
          expect(rect.width).toBe(pieceSide);
          expect(rect.height).toBe(pieceSide);
        }
        expect(rects.slice(0, grid).reduce((sum, rect) => sum + rect.width, 0)).toBe(plan.side);
      }
    }
  });
});
