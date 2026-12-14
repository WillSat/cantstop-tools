import { describe, expect, it } from 'vitest';
import { planTiles } from './tiles';

function coveredArea(tiles: ReturnType<typeof planTiles>): {
  area: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let area = 0;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = 0;
  let maxY = 0;
  for (const tile of tiles) {
    area += tile.coreWidth * tile.coreHeight;
    minX = Math.min(minX, tile.coreX);
    minY = Math.min(minY, tile.coreY);
    maxX = Math.max(maxX, tile.coreX + tile.coreWidth);
    maxY = Math.max(maxY, tile.coreY + tile.coreHeight);
  }
  return { area, minX, minY, maxX, maxY };
}

describe('planTiles', () => {
  it('covers a 512×512 image with 256 px tiles and 24 px context', () => {
    const tiles = planTiles(512, 512, { tile: 256, context: 24 });
    expect(tiles).toHaveLength(4);
    const covered = coveredArea(tiles);
    expect(covered).toEqual({ area: 512 * 512, minX: 0, minY: 0, maxX: 512, maxY: 512 });

    const topLeft = tiles[0];
    expect(topLeft).toMatchObject({
      coreX: 0,
      coreY: 0,
      coreWidth: 256,
      coreHeight: 256,
      sourceX: 0,
      sourceY: 0,
    });
    expect(topLeft.sourceX).toBe(Math.max(0, topLeft.coreX - 24));
    expect(topLeft.sourceY).toBe(Math.max(0, topLeft.coreY - 24));
    // Even input dimensions are required by PixelShuffle.
    expect(topLeft.inputWidth % 2).toBe(0);
    expect(topLeft.inputHeight % 2).toBe(0);
    // Edge tiles do not request pixels outside the source image.
    for (const tile of tiles) {
      expect(tile.sourceX).toBeGreaterThanOrEqual(0);
      expect(tile.sourceY).toBeGreaterThanOrEqual(0);
      expect(tile.sourceX + tile.inputWidth).toBeLessThanOrEqual(512 + 1);
      expect(tile.sourceY + tile.inputHeight).toBeLessThanOrEqual(512 + 1);
    }
  });

  it('pads odd source regions to even input dimensions', () => {
    const width = 101;
    const height = 33;
    const tiles = planTiles(width, height, { tile: 64, context: 8 });
    const covered = coveredArea(tiles);
    expect(covered.area).toBe(width * height);
    expect(covered.maxX).toBe(width);
    expect(covered.maxY).toBe(height);
    for (const tile of tiles) {
      expect(tile.inputWidth % 2).toBe(0);
      expect(tile.inputHeight % 2).toBe(0);
      expect(tile.inputWidth).toBeGreaterThanOrEqual(tile.coreWidth);
      expect(tile.inputHeight).toBeGreaterThanOrEqual(tile.coreHeight);
    }
    // The last column/row are partial cores.
    expect(tiles.some((tile) => tile.coreWidth === width % 64)).toBe(true);
    expect(tiles.some((tile) => tile.coreHeight === height % 64)).toBe(true);
  });

  it('handles a 1×1 source without context', () => {
    const tiles = planTiles(1, 1, { tile: 256, context: 0 });
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({
      coreX: 0,
      coreY: 0,
      coreWidth: 1,
      coreHeight: 1,
      sourceX: 0,
      sourceY: 0,
      inputWidth: 2,
      inputHeight: 2,
    });
  });

  it('respects context clamps at image borders', () => {
    const tiles = planTiles(600, 300, { tile: 256, context: 24 });
    expect(tiles).toHaveLength(3 * 2);
    const rightEdge = tiles.find((tile) => tile.coreX === 512)!;
    expect(rightEdge.coreWidth).toBe(88);
    expect(rightEdge.sourceX).toBe(512 - 24);
    // The right edge clamps at 600: 24 px left context + 88 px core, even.
    expect(rightEdge.inputWidth).toBe(24 + 88);
    const bottomRight = tiles[tiles.length - 1];
    expect(bottomRight.coreY).toBe(256);
    expect(bottomRight.coreHeight).toBe(44);
  });

  it('rejects invalid dimensions', () => {
    expect(() => planTiles(0, 10, { tile: 64, context: 4 })).toThrow();
    expect(() => planTiles(10, 10, { tile: 0, context: 4 })).toThrow();
    expect(() => planTiles(10, 10, { tile: 64, context: -1 })).toThrow();
    expect(() => planTiles(10.5, 10, { tile: 64, context: 4 })).toThrow();
  });
});
