import { useCallback, useEffect, useRef, useState } from 'react';
import { FileDropzone } from '../common/FileDropzone';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { useToast } from '../ui/Toast';
import { CloseIcon, DownloadIcon, RotateCcwIcon, SpinnerIcon } from '../icons';
import { getCropClient } from '../../lib/crop/client';
import { detectSourceFormat } from '../../lib/formats';
import { t } from '../../lib/i18n';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { baseName, clamp, cn, formatBytes } from '../../lib/utils';

type GridSize = 2 | 3;

interface SliceSource {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

interface SquareSelection {
  x: number;
  y: number;
  size: number;
}

interface Interaction {
  kind: 'move' | 'resize';
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originSize: number;
  scaleX: number;
  scaleY: number;
}

interface SliceTabProps {
  active: boolean;
  onDeliver: (files: File[]) => void;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode image'));
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed'))),
      'image/png',
    );
  });
}

function centeredSquare(width: number, height: number): SquareSelection {
  const size = Math.min(width, height);
  return {
    x: Math.round((width - size) / 2),
    y: Math.round((height - size) / 2),
    size,
  };
}

export function SliceTab({ active, onDeliver }: SliceTabProps) {
  const toast = useToast();
  const previewUrlRef = useRef<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [source, setSource] = useState<SliceSource | null>(null);
  const [square, setSquare] = useState<SquareSelection | null>(null);
  const [grid, setGrid] = useState<GridSize>(2);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [interaction, setInteraction] = useState<Interaction | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!interaction || !source || !square) return;
    const onPointerMove = (event: PointerEvent) => {
      const dx = (event.clientX - interaction.startX) * interaction.scaleX;
      const dy = (event.clientY - interaction.startY) * interaction.scaleY;
      if (interaction.kind === 'move') {
        setSquare({
          ...square,
          x: Math.round(
            clamp(interaction.originX + dx, 0, source.width - interaction.originSize),
          ),
          y: Math.round(
            clamp(interaction.originY + dy, 0, source.height - interaction.originSize),
          ),
        });
      } else {
        const maxSize = Math.min(source.width - interaction.originX, source.height - interaction.originY);
        const size = Math.round(
          clamp(
            interaction.originSize + Math.max(dx, dy),
            Math.min(32, maxSize),
            maxSize,
          ),
        );
        setSquare({
          x: interaction.originX,
          y: interaction.originY,
          size,
        });
      }
    };
    const stop = () => setInteraction(null);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [interaction, source, square]);

  const loadFile = useCallback(
    async (file: File) => {
      if (detectSourceFormat(file) === 'unknown' || file.size === 0) {
        toast.push(t('Unrecognized image format', '无法识别这张图片的格式'), 'error');
        return;
      }
      setIsLoading(true);
      try {
        const preview = await getCropClient().loadPreview(file);
        const url = URL.createObjectURL(preview.blob);
        if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = url;
        setSource({ file, previewUrl: url, width: preview.width, height: preview.height });
        setSquare(centeredSquare(preview.width, preview.height));
      } catch {
        toast.push(t('Could not read this image.', '图片读取失败。'), 'error');
      } finally {
        setIsLoading(false);
      }
    },
    [toast],
  );

  useWindowPaste((files) => {
    const file = files[0];
    if (file) void loadFile(file);
  }, active);

  const reset = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setSource(null);
    setSquare(null);
  };

  const resetSquare = () => {
    if (source) setSquare(centeredSquare(source.width, source.height));
  };

  const startInteraction = (
    event: React.PointerEvent<HTMLElement>,
    kind: 'move' | 'resize',
  ) => {
    if (!source || !square || event.button !== 0) return;
    const rect = imageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    setInteraction({
      kind,
      startX: event.clientX,
      startY: event.clientY,
      originX: square.x,
      originY: square.y,
      originSize: square.size,
      scaleX: source.width / rect.width,
      scaleY: source.height / rect.height,
    });
  };

  const exportSlices = async () => {
    if (!source || !square || isExporting) return;
    setIsExporting(true);
    let fullUrl: string | null = null;
    try {
      // Round down to a multiple of the grid so every exported piece is a
      // perfect square rather than differing by a pixel.
      const selected = Math.max(1, Math.round(square.size));
      const side = Math.max(grid, Math.floor(selected / grid) * grid);
      const offset = Math.floor((selected - side) / 2);
      const full = await getCropClient().export({
        file: source.file,
        format: 'png',
        quality: 100,
        output: { width: side, height: side },
        crop: {
          x: Math.round(square.x + offset),
          y: Math.round(square.y + offset),
          width: side,
          height: side,
        },
      });
      fullUrl = URL.createObjectURL(full.blob);
      const image = await loadImage(fullUrl);
      const files: File[] = [];
      const suffix = grid === 2 ? '4-square' : '9-square';
      for (let row = 0; row < grid; row += 1) {
        for (let column = 0; column < grid; column += 1) {
          const x0 = Math.round((column * side) / grid);
          const x1 = Math.round(((column + 1) * side) / grid);
          const y0 = Math.round((row * side) / grid);
          const y1 = Math.round(((row + 1) * side) / grid);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, x1 - x0);
          canvas.height = Math.max(1, y1 - y0);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Canvas unavailable');
          context.drawImage(image, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
          const blob = await canvasToBlob(canvas);
          files.push(
            new File(
              [blob],
              `${baseName(source.file.name)}-${suffix}-${row * grid + column + 1}.png`,
              { type: 'image/png', lastModified: Date.now() },
            ),
          );
        }
      }
      onDeliver(files);
    } catch {
      toast.push(t('Could not split this image.', '图片切图失败。'), 'error');
    } finally {
      if (fullUrl) URL.revokeObjectURL(fullUrl);
      setIsExporting(false);
    }
  };

  const squareStyle =
    square && source
      ? {
          left: `${(square.x / source.width) * 100}%`,
          top: `${(square.y / source.height) * 100}%`,
          width: `${(square.size / source.width) * 100}%`,
          height: `${(square.size / source.height) * 100}%`,
        }
      : undefined;

  return (
    <div>

      {!source || !square ? (
        <div>
          {isLoading ? (
            <div className="flex h-[380px] flex-col items-center justify-center gap-3 rounded-[26px] border border-line bg-surface/70 shadow-panel">
              <SpinnerIcon size={20} className="text-accent" />
              <p className="text-[12px] text-muted">{t('Reading image', '正在读取图片')}</p>
            </div>
          ) : (
            <FileDropzone
              onFiles={(files) => void loadFile(files[0])}
              multiple={false}
              title={t('Drop an image to slice, or click to choose', '拖入要切图的图片，或点击选择')}
              draggingTitle={t('Drop to open the image', '松开以打开图片')}
              chooseLabel={t('Choose an image', '选择图片')}
            />
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-6">
          <section className="min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-ink" title={source.file.name}>
                  {source.file.name}
                </p>
                <p className="mt-0.5 font-mono text-[9.5px] text-faint">
                  {source.width} × {source.height} · {formatBytes(source.file.size)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <IconButton
                  label={t('Reset square', '重置正方形选区')}
                  size="sm"
                  disabled={isExporting || Boolean(interaction)}
                  onClick={resetSquare}
                >
                  <RotateCcwIcon size={14} />
                </IconButton>
                <IconButton
                  label={t('Remove image', '移除图片')}
                  size="sm"
                  disabled={isExporting}
                  onClick={reset}
                >
                  <CloseIcon size={14} />
                </IconButton>
              </div>
            </div>

            <div className="flex min-h-[260px] items-center justify-center bg-sunken/20 p-4 sm:p-6">
              <div className="relative inline-block max-w-full overflow-hidden rounded-lg">
                <img
                  ref={imageRef}
                  src={source.previewUrl}
                  alt={source.file.name}
                  className="block max-h-[560px] w-auto max-w-full select-none object-contain"
                  draggable={false}
                />
                <div
                  onPointerDown={(event) => startInteraction(event, 'move')}
                  className="absolute cursor-grab touch-none border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] active:cursor-grabbing"
                  style={squareStyle}
                >
                  <div
                    className="pointer-events-none absolute inset-0 grid"
                    style={{
                      gridTemplateColumns: `repeat(${grid}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${grid}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: grid * grid }, (_, index) => (
                      <span key={index} className="border border-white/70" />
                    ))}
                  </div>
                  <span
                    onPointerDown={(event) => startInteraction(event, 'resize')}
                    className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize rounded-full border-2 border-paper bg-accent shadow-sm"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </section>

          <aside className="min-w-0 rounded-[24px] border border-line bg-surface shadow-panel">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[13px] font-medium text-ink">{t('Grid settings', '切图设置')}</h2>
            </div>
            <div className="space-y-4 px-5 py-4">
              <div>
                <span className="mb-2 block text-[11px] text-muted">{t('Grid', '宫格')}</span>
                <div className="grid grid-cols-2 gap-2">
                  {([2, 3] as const).map((size) => {
                    const activeGrid = grid === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        aria-pressed={activeGrid}
                        disabled={isExporting}
                        onClick={() => setGrid(size)}
                        className={cn(
                          'flex flex-col items-center gap-2 rounded-xl border px-3 py-3 transition-colors',
                          activeGrid
                            ? 'border-accent/60 bg-accent-soft'
                            : 'border-line bg-surface hover:border-line-strong',
                          isExporting && 'pointer-events-none opacity-50',
                        )}
                      >
                        <span
                          className="grid size-5 gap-px"
                          style={{
                            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                            gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
                          }}
                          aria-hidden="true"
                        >
                          {Array.from({ length: size * size }, (_, index) => (
                            <span key={index} className="rounded-[1px] bg-current opacity-60" />
                          ))}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-ink">
                          {size} × {size}
                        </span>
                        <span className="text-[9px] text-faint">
                          {size === 2 ? t('4 pieces', '四宫格') : t('9 pieces', '九宫格')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 border-t border-line pt-3.5 text-[10.5px]">
                <div className="flex items-baseline justify-between">
                  <span className="text-faint">{t('Square area', '正方形选区')}</span>
                  <span className="font-mono tabular-nums text-ink">
                    {Math.round(square.size)} × {Math.round(square.size)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-faint">{t('Output', '输出')}</span>
                  <span className="font-mono tabular-nums text-ink">{grid * grid} PNG</span>
                </div>
              </div>

              <Button
                size="lg"
                className="w-full"
                icon={<DownloadIcon size={14} />}
                loading={isExporting}
                disabled={isExporting}
                onClick={() => void exportSlices()}
              >
                {isExporting
                  ? t('Splitting', '正在切图')
                  : t('Slice & continue', '切图并继续导出')}
              </Button>

              <p className="text-center text-[10px] leading-relaxed text-faint">
                {t(
                  'Drag the square to move it; drag its corner to resize. Pieces keep the source resolution.',
                  '拖动正方形选区调整位置，拖动右下角调整大小；切图保持原图分辨率。',
                )}
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
