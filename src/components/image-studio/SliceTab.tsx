import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { FileDropzone } from '../common/FileDropzone';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { useToast } from '../ui/Toast';
import { CloseIcon, DownloadIcon, RotateCcwIcon, SpinnerIcon } from '../icons';
import { getCropClient } from '../../lib/crop/client';
import {
  adjustSquareByKey,
  centeredSquare,
  MIN_SLICE_SIZE,
  moveSquareBy,
  planSliceCrop,
  resizeSquare,
  setSquarePosition,
  setSquareSize,
  slicePieceRect,
  type SliceSquare,
} from '../../lib/crop/slice';
import { detectSourceFormat } from '../../lib/formats';
import { t } from '../../lib/i18n';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { baseName, cn, formatBytes } from '../../lib/utils';

type GridSize = 2 | 3;

interface SliceSource {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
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

const KEYBOARD_HINT_ID = 'slice-keyboard-hint';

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

function SliceNumberField({
  label,
  value,
  min,
  max,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number.parseInt(draft, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };

  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[10px] text-faint">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={label}
        value={draft}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            commit();
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-full rounded-lg border border-line bg-surface px-2 font-mono text-[12px] tabular-nums text-ink transition-colors focus:border-accent/60 disabled:opacity-50"
      />
    </label>
  );
}

export function SliceTab({ active, onDeliver }: SliceTabProps) {
  const toast = useToast();
  const previewUrlRef = useRef<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [source, setSource] = useState<SliceSource | null>(null);
  const [square, setSquare] = useState<SliceSquare | null>(null);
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
    if (!interaction || !source) return;
    const onPointerMove = (event: PointerEvent) => {
      const dx = (event.clientX - interaction.startX) * interaction.scaleX;
      const dy = (event.clientY - interaction.startY) * interaction.scaleY;
      const origin: SliceSquare = {
        x: interaction.originX,
        y: interaction.originY,
        size: interaction.originSize,
      };
      if (interaction.kind === 'move') {
        setSquare(moveSquareBy(origin, dx, dy, source.width, source.height));
      } else {
        setSquare(resizeSquare(origin, Math.max(dx, dy), source.width, source.height));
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
  }, [interaction, source]);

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

  const startInteraction = (event: React.PointerEvent<HTMLElement>, kind: 'move' | 'resize') => {
    if (!source || !square || isExporting || event.button !== 0) return;
    const rect = imageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus({ preventScroll: true });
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

  const handleSquareKeyDown = (event: ReactKeyboardEvent<HTMLElement>, mode: 'move' | 'resize') => {
    if (!source || !square || isExporting) return;
    const next = adjustSquareByKey(
      square,
      event.key,
      source.width,
      source.height,
      mode,
      event.shiftKey,
    );
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    setSquare(next);
  };

  const exportSlices = async () => {
    if (!source || !square || isExporting) return;
    setIsExporting(true);
    let fullUrl: string | null = null;
    try {
      // Rounds the export side down to a multiple of the grid so every piece
      // is an exact square rather than differing by a pixel.
      const plan = planSliceCrop(square, grid);
      const full = await getCropClient().export({
        file: source.file,
        format: 'png',
        quality: 100,
        output: { width: plan.side, height: plan.side },
        crop: plan.crop,
      });
      fullUrl = URL.createObjectURL(full.blob);
      const image = await loadImage(fullUrl);
      const files: File[] = [];
      const suffix = grid === 2 ? '4-square' : '9-square';
      for (let index = 0; index < grid * grid; index += 1) {
        const rect = slicePieceRect(index, grid, plan.side);
        const canvas = document.createElement('canvas');
        canvas.width = rect.width;
        canvas.height = rect.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas unavailable');
        context.drawImage(
          image,
          rect.x,
          rect.y,
          rect.width,
          rect.height,
          0,
          0,
          rect.width,
          rect.height,
        );
        const blob = await canvasToBlob(canvas);
        files.push(
          new File([blob], `${baseName(source.file.name)}-${suffix}-${index + 1}.png`, {
            type: 'image/png',
            lastModified: Date.now(),
          }),
        );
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

  const squareSize = square ? Math.round(square.size) : 0;
  const exportMaxSize =
    source && square
      ? Math.min(source.width - Math.round(square.x), source.height - Math.round(square.y))
      : MIN_SLICE_SIZE;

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
              title={t(
                'Drop an image to slice, or click to choose',
                '拖入要切图的图片，或点击选择',
              )}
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

            <div className="flex min-h-[260px] items-center justify-center bg-sunken/20 p-5 sm:p-6">
              <div className="relative inline-block max-w-full">
                <div className="relative overflow-hidden rounded-lg">
                  <img
                    ref={imageRef}
                    src={source.previewUrl}
                    alt={source.file.name}
                    className="block max-h-[560px] w-auto max-w-full select-none object-contain"
                    draggable={false}
                  />
                  {squareStyle ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute border-2 border-transparent"
                      style={{
                        ...squareStyle,
                        boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.35)',
                      }}
                    />
                  ) : null}
                </div>
                {squareStyle ? (
                  <div
                    role="group"
                    tabIndex={0}
                    aria-roledescription={t('Resizable square selection', '可调整大小的正方形选区')}
                    aria-label={t(
                      `Square selection, ${squareSize} × ${squareSize} pixels at ${Math.round(square.x)}, ${Math.round(square.y)}. Arrow keys move; hold Shift for 10 px steps.`,
                      `正方形选区 ${squareSize} × ${squareSize} 像素，位置 ${Math.round(square.x)}, ${Math.round(square.y)}。方向键移动，按住 Shift 每次 10 像素。`,
                    )}
                    aria-describedby={KEYBOARD_HINT_ID}
                    onPointerDown={(event) => startInteraction(event, 'move')}
                    onKeyDown={(event) => handleSquareKeyDown(event, 'move')}
                    className="absolute z-10 cursor-grab touch-none border-2 border-white active:cursor-grabbing"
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
                    <button
                      type="button"
                      aria-label={t(
                        `Resize square selection, currently ${squareSize} × ${squareSize} pixels. Right or Down grows, Left or Up shrinks; hold Shift for 10 px steps; Home resets to the minimum size.`,
                        `调整正方形选区大小，当前 ${squareSize} × ${squareSize} 像素。右/下方向键放大，左/上方向键缩小；按住 Shift 每次 10 像素；Home 回到最小尺寸。`,
                      )}
                      aria-describedby={KEYBOARD_HINT_ID}
                      onPointerDown={(event) => startInteraction(event, 'resize')}
                      onKeyDown={(event) => handleSquareKeyDown(event, 'resize')}
                      className="group absolute flex size-10 cursor-nwse-resize touch-none items-center justify-center rounded-full"
                      style={{ right: -20, bottom: -20 }}
                    >
                      <span
                        aria-hidden="true"
                        className="block size-4 rounded-full border-2 border-paper bg-accent shadow-sm transition-transform duration-150 group-hover:scale-110 group-focus-visible:scale-110"
                      />
                    </button>
                  </div>
                ) : null}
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

              <div className="border-t border-line pt-4">
                <span className="mb-2 block text-[11px] text-muted">
                  {t('Selection position & size', '选区位置与大小')}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <SliceNumberField
                    label={t('Size (px)', '尺寸 (px)')}
                    value={squareSize}
                    min={MIN_SLICE_SIZE}
                    max={exportMaxSize}
                    disabled={isExporting}
                    onCommit={(value) =>
                      setSquare(setSquareSize(square, value, source.width, source.height))
                    }
                  />
                  <SliceNumberField
                    label="X (px)"
                    value={Math.round(square.x)}
                    min={0}
                    max={Math.max(0, source.width - squareSize)}
                    disabled={isExporting}
                    onCommit={(value) =>
                      setSquare(
                        setSquarePosition(square, value, square.y, source.width, source.height),
                      )
                    }
                  />
                  <SliceNumberField
                    label="Y (px)"
                    value={Math.round(square.y)}
                    min={0}
                    max={Math.max(0, source.height - squareSize)}
                    disabled={isExporting}
                    onCommit={(value) =>
                      setSquare(
                        setSquarePosition(square, square.x, value, source.width, source.height),
                      )
                    }
                  />
                </div>
              </div>

              <div className="space-y-1 border-t border-line pt-3.5 text-[10.5px]">
                <div className="flex items-baseline justify-between">
                  <span className="text-faint">{t('Square area', '正方形选区')}</span>
                  <span className="font-mono tabular-nums text-ink">
                    {squareSize} × {squareSize} px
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
                {isExporting ? t('Splitting', '正在切图') : t('Slice & continue', '切图并继续导出')}
              </Button>

              <p
                id={KEYBOARD_HINT_ID}
                className="text-center text-[10px] leading-relaxed text-faint"
              >
                {t(
                  'Drag the square to move it, or drag the corner handle to resize. You can also use the Size / X / Y fields. Keyboard: Tab to the square and use arrow keys to move (Shift: 10 px); Tab to the corner handle to resize.',
                  '拖动正方形选区调整位置，拖动右下角控制点调整大小；也可直接填写尺寸 / X / Y。键盘：Tab 到选区后用方向键移动（Shift 每次 10 像素），Tab 到右下角控制点后用方向键缩放。',
                )}
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
