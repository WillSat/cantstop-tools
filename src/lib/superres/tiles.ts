export interface TilePlan {
  coreX: number;
  coreY: number;
  coreWidth: number;
  coreHeight: number;
  sourceX: number;
  sourceY: number;
  inputWidth: number;
  inputHeight: number;
}

export interface TileOptions {
  tile: number;
  context: number;
}

/**
 * Plan overlapping tiles for a source image.
 *
 * Each tile runs the model on a core area plus context pixels, then only the
 * core is copied back. RRDBNet PixelShuffle requires even input dimensions, so
 * odd source regions are padded (edge-replicated by `tileInput`) by one pixel.
 */
export function planTiles(width: number, height: number, options: TileOptions): TilePlan[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new Error(`Invalid image dimensions: ${width} × ${height}`);
  }
  if (!Number.isInteger(options.tile) || options.tile <= 0) {
    throw new Error(`Invalid tile size: ${options.tile}`);
  }
  if (!Number.isInteger(options.context) || options.context < 0) {
    throw new Error(`Invalid tile context: ${options.context}`);
  }
  const { tile, context } = options;
  const tiles: TilePlan[] = [];
  for (let coreY = 0; coreY < height; coreY += tile) {
    for (let coreX = 0; coreX < width; coreX += tile) {
      const coreWidth = Math.min(tile, width - coreX);
      const coreHeight = Math.min(tile, height - coreY);

      const sourceX = Math.max(0, coreX - context);
      const sourceY = Math.max(0, coreY - context);
      const sourceWidth = Math.min(width, coreX + coreWidth + context) - sourceX;
      const sourceHeight = Math.min(height, coreY + coreHeight + context) - sourceY;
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
