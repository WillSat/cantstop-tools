import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FileDropzone } from '../common/FileDropzone';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { CheckIcon, DownloadIcon, ImagePlusIcon, SpinnerIcon, TrashIcon } from '../icons';
import { getCropClient } from '../../lib/crop/client';
import {
  detectSourceFormat,
  FILE_ACCEPT,
  needsWorkerDecode,
  type SourceFormat,
} from '../../lib/formats';
import { t } from '../../lib/i18n';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { uid } from '../../lib/utils';
import { cn } from '../../lib/utils';

const MAX_SOURCES = 20;
const MAX_EXPORT_SIDE = 16384;
const VIEW_MAX_HEIGHT = 520;
const DRAG_TYPE = 'application/x-cantstop-collage';

type Edge = 'top' | 'right' | 'bottom' | 'left';

interface CollageSource {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
  width: number;
  height: number;
  source: SourceFormat;
}

interface CollageTile {
  id: string;
  sourceId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Placement {
  x: number;
  y: number;
  width: number;
  height: number;
  edge: Edge;
  targetId: string;
}

interface HoverTarget extends Placement {
  valid: boolean;
}

interface Bounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

interface DragState {
  tileId: string;
  startX: number;
  startY: number;
}

interface CollageTabProps {
  active: boolean;
  onDeliver: (files: File[]) => void;
}

const QUADRANT_CLIP: Record<Edge, string> = {
  top: 'polygon(0 0, 100% 0, 50% 50%)',
  right: 'polygon(100% 0, 100% 100%, 50% 50%)',
  bottom: 'polygon(100% 100%, 0 100%, 50% 50%)',
  left: 'polygon(0 100%, 0 0, 50% 50%)',
};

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

function overlaps(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function touches(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
): boolean {
  const verticalOverlap = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  const horizontalOverlap = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  return (
    ((a.x + a.width === b.x || b.x + b.width === a.x) && verticalOverlap > 0) ||
    ((a.y + a.height === b.y || b.y + b.height === a.y) && horizontalOverlap > 0)
  );
}

function isConnected(
  rects: Array<{ x: number; y: number; width: number; height: number }>,
): boolean {
  if (rects.length <= 1) return true;
  const visited = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const index = queue.pop()!;
    for (let other = 0; other < rects.length; other += 1) {
      if (visited.has(other)) continue;
      if (touches(rects[index], rects[other])) {
        visited.add(other);
        queue.push(other);
      }
    }
  }
  return visited.size === rects.length;
}

function edgeFromPoint(tile: CollageTile, x: number, y: number): Edge {
  const u = (x - tile.x) / Math.max(1, tile.width);
  const v = (y - tile.y) / Math.max(1, tile.height);
  if (v < u && v < 1 - u) return 'top';
  if (v > u && v > 1 - u) return 'bottom';
  if (u > v && u > 1 - v) return 'right';
  return 'left';
}

function placementFor(source: CollageSource, target: CollageTile, edge: Edge): Placement {
  if (edge === 'top' || edge === 'bottom') {
    const width = target.width;
    const height = Math.max(1, Math.round(source.height * (width / source.width)));
    return {
      x: target.x,
      y: edge === 'top' ? target.y - height : target.y + target.height,
      width,
      height,
      edge,
      targetId: target.id,
    };
  }
  const height = target.height;
  const width = Math.max(1, Math.round(source.width * (height / source.height)));
  return {
    x: edge === 'left' ? target.x - width : target.x + target.width,
    y: target.y,
    width,
    height,
    edge,
    targetId: target.id,
  };
}

function EdgeOverlay({ activeEdge, valid }: { activeEdge: Edge | null; valid: boolean }) {
  return (
    <span className="pointer-events-none absolute inset-0 z-[2]">
      {(Object.keys(QUADRANT_CLIP) as Edge[]).map((edge) => (
        <span
          key={edge}
          className={cn(
            'absolute inset-0 transition-colors duration-75',
            activeEdge === edge && (valid ? 'bg-accent/25' : 'bg-danger/25'),
          )}
          style={{ clipPath: QUADRANT_CLIP[edge] }}
        />
      ))}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <g stroke="rgba(0,0,0,0.4)" strokeWidth="1.6">
          <line x1="0" y1="0" x2="100" y2="100" />
          <line x1="100" y1="0" x2="0" y2="100" />
        </g>
        <g stroke="rgba(255,255,255,0.95)" strokeWidth="0.8">
          <line x1="0" y1="0" x2="100" y2="100" />
          <line x1="100" y1="0" x2="0" y2="100" />
        </g>
      </svg>
    </span>
  );
}

export function CollageTab({ active, onDeliver }: CollageTabProps) {
  const toast = useToast();
  const canvasHintId = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const urlsRef = useRef<string[]>([]);
  const hoverRef = useRef<HoverTarget | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const [sources, setSources] = useState<CollageSource[]>([]);
  const [tiles, setTiles] = useState<CollageTile[]>([]);
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [draggingTileId, setDraggingTileId] = useState<string | null>(null);
  const [draggingSourceId, setDraggingSourceId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [hoverTarget, setHoverTarget] = useState<HoverTarget | null>(null);
  const [hostWidth, setHostWidth] = useState(0);

  const sourceMap = useMemo(() => new Map(sources.map((source) => [source.id, source])), [sources]);
  const tileSources = useMemo(
    () =>
      tiles.flatMap((tile) => {
        const source = sourceMap.get(tile.sourceId);
        return source ? [{ tile, source }] : [];
      }),
    [tiles, sourceMap],
  );
  const bounds = useMemo<Bounds>(() => {
    if (tileSources.length === 0) return { minX: 0, minY: 0, width: 0, height: 0 };
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const { tile } of tileSources) {
      minX = Math.min(minX, tile.x);
      minY = Math.min(minY, tile.y);
      maxX = Math.max(maxX, tile.x + tile.width);
      maxY = Math.max(maxY, tile.y + tile.height);
    }
    return { minX, minY, width: maxX - minX, height: maxY - minY };
  }, [tileSources]);

  const viewScale = useMemo(() => {
    if (bounds.width <= 0 || bounds.height <= 0 || hostWidth <= 0) return 1;
    return Math.min(1, (hostWidth - 64) / bounds.width, VIEW_MAX_HEIGHT / bounds.height);
  }, [bounds, hostWidth]);

  const selectedTile = selectedTileId
    ? (tiles.find((tile) => tile.id === selectedTileId) ?? null)
    : null;
  const selectedSource = selectedTile ? (sourceMap.get(selectedTile.sourceId) ?? null) : null;
  const showEdgeHints = tiles.length > 0 && Boolean(draggingTileId || draggingSourceId);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setHostWidth(width);
    });
    observer.observe(host);
    setHostWidth(host.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      for (const url of urlsRef.current) URL.revokeObjectURL(url);
      urlsRef.current = [];
    };
  }, []);

  const setHover = (next: HoverTarget | null) => {
    hoverRef.current = next;
    setHoverTarget(next);
  };

  const pointToCanvas = (clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return null;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: bounds.minX + (clientX - rect.left) / viewScale,
      y: bounds.minY + (clientY - rect.top) / viewScale,
    };
  };

  const sourceForPlacement = (): CollageSource | null => {
    if (draggingSourceId) return sourceMap.get(draggingSourceId) ?? null;
    if (!draggingTileId) return null;
    const tile = tiles.find((candidate) => candidate.id === draggingTileId);
    return tile ? (sourceMap.get(tile.sourceId) ?? null) : null;
  };

  const resolveHover = (
    clientX: number,
    clientY: number,
    source: CollageSource,
    excludeTileId?: string,
  ): HoverTarget | null => {
    const point = pointToCanvas(clientX, clientY);
    if (!point) return null;
    const target = tiles.find(
      (tile) =>
        tile.id !== excludeTileId &&
        point.x >= tile.x &&
        point.x <= tile.x + tile.width &&
        point.y >= tile.y &&
        point.y <= tile.y + tile.height,
    );
    if (!target) return null;
    const edge = edgeFromPoint(target, point.x, point.y);
    const placement = placementFor(source, target, edge);
    const others = tiles.filter((tile) => tile.id !== excludeTileId);
    const valid =
      !others.some((tile) => overlaps(placement, tile)) && isConnected([...others, placement]);
    return { ...placement, valid };
  };

  useEffect(() => {
    if (!draggingTileId) return;
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      setDragOffset({
        x: event.clientX - drag.startX,
        y: event.clientY - drag.startY,
      });
      const source = sourceForPlacement();
      setHover(source ? resolveHover(event.clientX, event.clientY, source, draggingTileId) : null);
    };
    const onPointerUp = () => {
      const hover = hoverRef.current;
      const draggedId = draggingTileId;
      if (hover?.valid && draggedId) {
        setTiles((current) =>
          current.map((tile) =>
            tile.id === draggedId
              ? {
                  ...tile,
                  x: hover.x,
                  y: hover.y,
                  width: hover.width,
                  height: hover.height,
                }
              : tile,
          ),
        );
      } else if (hover) {
        toast.push(
          t(
            'That edge would overlap another image. Choose a different area.',
            '该边会与其他图片重叠，请换一个区域。',
          ),
          'error',
        );
      } else if (Math.abs(dragOffset.x) > 4 || Math.abs(dragOffset.y) > 4) {
        toast.push(
          t(
            'Drop the image on one of the four areas of another image.',
            '请把图片放到另一张图片的四个区域之一。',
          ),
          'error',
        );
      }
      dragRef.current = null;
      setDraggingTileId(null);
      setDragOffset({ x: 0, y: 0 });
      setHover(null);
    };
    const onCancel = () => {
      dragRef.current = null;
      setDraggingTileId(null);
      setDragOffset({ x: 0, y: 0 });
      setHover(null);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [draggingTileId, dragOffset.x, dragOffset.y, sourceMap, tiles, toast, viewScale]);

  const addImages = async (files: File[]) => {
    const valid = files.filter((file) => detectSourceFormat(file) !== 'unknown' && file.size > 0);
    if (valid.length === 0) {
      toast.push(t('Choose supported image files.', '请选择支持的图片文件。'), 'error');
      return;
    }
    if (sources.length + valid.length > MAX_SOURCES) {
      toast.push(
        t(`Up to ${MAX_SOURCES} images can be added.`, `最多可添加 ${MAX_SOURCES} 张图片。`),
        'error',
      );
      return;
    }

    setIsLoading(true);
    for (const file of valid) {
      try {
        const preview = await getCropClient().loadPreview(file);
        const url = URL.createObjectURL(preview.blob);
        await loadImage(url);
        urlsRef.current.push(url);
        setSources((current) => [
          ...current,
          {
            id: uid(),
            file,
            name: file.name,
            previewUrl: url,
            width: preview.width,
            height: preview.height,
            source: detectSourceFormat(file),
          },
        ]);
      } catch {
        toast.push(t(`${file.name} could not be read.`, `${file.name} 读取失败。`), 'error');
      }
    }
    setIsLoading(false);
  };

  useWindowPaste((files) => void addImages(files), active);

  const addTileWithPlacement = (source: CollageSource, placement: Placement) => {
    const tile: CollageTile = {
      id: uid(),
      sourceId: source.id,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
    };
    setTiles((current) => [...current, tile]);
    setSelectedTileId(tile.id);
  };

  const addTile = (source: CollageSource) => {
    if (tiles.length === 0) {
      addTileWithPlacement(source, {
        x: 0,
        y: 0,
        width: source.width,
        height: source.height,
        edge: 'right',
        targetId: '',
      });
      return;
    }
    const anchor =
      (selectedTileId ? tiles.find((tile) => tile.id === selectedTileId) : null) ??
      tiles[tiles.length - 1];
    const edges: Edge[] = ['right', 'bottom', 'left', 'top'];
    const others = tiles;
    const options = edges
      .map((edge) => placementFor(source, anchor, edge))
      .filter(
        (placement) =>
          !others.some((tile) => overlaps(placement, tile)) && isConnected([...others, placement]),
      );
    if (options.length === 0) {
      toast.push(
        t('No adjacent position is available for this image.', '没有可用的相邻位置。'),
        'error',
      );
      return;
    }
    addTileWithPlacement(source, options[0]);
  };

  const removeSelectedTile = () => {
    if (!selectedTileId) return;
    setTiles((current) => {
      const remaining = current.filter((tile) => tile.id !== selectedTileId);
      const rects = remaining.map((tile) => ({
        x: tile.x,
        y: tile.y,
        width: tile.width,
        height: tile.height,
      }));
      if (isConnected(rects)) return remaining;
      const targetHeight = Math.max(...remaining.map((tile) => tile.height));
      let cursor = 0;
      return remaining.map((tile) => {
        const source = sourceMap.get(tile.sourceId);
        const scale = source ? targetHeight / source.height : 1;
        const width = source ? Math.round(source.width * scale) : tile.width;
        const next = { ...tile, x: cursor, y: 0, width, height: targetHeight };
        cursor += width;
        return next;
      });
    });
    setSelectedTileId(null);
  };

  const onTrayDragStart = (event: React.DragEvent<HTMLButtonElement>, source: CollageSource) => {
    event.dataTransfer.setData(DRAG_TYPE, source.id);
    event.dataTransfer.setData('text/plain', source.id);
    event.dataTransfer.effectAllowed = 'copy';
    setDraggingSourceId(source.id);
    setHover(null);
  };

  const clearTrayDrag = () => {
    setDraggingSourceId(null);
    setDragOver(false);
    setHover(null);
  };

  const exportCollage = async () => {
    if (tiles.length === 0 || isExporting) return;
    if (bounds.width > MAX_EXPORT_SIDE || bounds.height > MAX_EXPORT_SIDE) {
      toast.push(
        t(
          `The transparent collage is too large to export (${bounds.width} × ${bounds.height} px).`,
          `拼图尺寸过大，无法导出（${bounds.width} × ${bounds.height} px）。`,
        ),
        'error',
      );
      return;
    }

    setIsExporting(true);
    setExportProgress(t('Reading original images', '正在读取原图'));
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bounds.width));
      canvas.height = Math.max(1, Math.round(bounds.height));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';

      let loaded = 0;
      for (const { tile, source } of tileSources) {
        loaded += 1;
        setExportProgress(
          t(
            `Reading original image ${loaded}/${tileSources.length}`,
            `正在读取原图 ${loaded}/${tileSources.length}`,
          ),
        );
        let bitmap: ImageBitmap;
        if (!needsWorkerDecode(source.source)) {
          try {
            bitmap = await createImageBitmap(source.file);
          } catch {
            const full = await getCropClient().export({
              file: source.file,
              format: 'png',
              quality: 100,
              output: { width: source.width, height: source.height },
              crop: { x: 0, y: 0, width: source.width, height: source.height },
            });
            bitmap = await createImageBitmap(full.blob);
          }
        } else {
          const full = await getCropClient().export({
            file: source.file,
            format: 'png',
            quality: 100,
            output: { width: source.width, height: source.height },
            crop: { x: 0, y: 0, width: source.width, height: source.height },
          });
          bitmap = await createImageBitmap(full.blob);
        }
        // Layout dimensions can be larger than the source: the export
        // upscales proportionally rather than pasting at original pixels.
        context.drawImage(
          bitmap,
          tile.x - bounds.minX,
          tile.y - bounds.minY,
          tile.width,
          tile.height,
        );
        bitmap.close();
      }

      const blob = await canvasToBlob(canvas);
      onDeliver([
        new File([blob], `collage-${Date.now()}.png`, {
          type: 'image/png',
          lastModified: Date.now(),
        }),
      ]);
    } catch {
      toast.push(t('Could not create the collage.', '生成拼图失败。'), 'error');
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  return (
    <div>
      <div className="grid items-start gap-4 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-6">
        <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[12px] font-medium text-ink">{t('Images', '图片')}</h2>
            <span className="font-mono text-[9px] text-faint">
              {String(sources.length).padStart(2, '0')}
            </span>
          </div>
          <div className="p-3 sm:p-4">
            <FileDropzone
              compact
              accept={FILE_ACCEPT}
              onFiles={(files) => void addImages(files)}
              disabled={isLoading || isExporting}
              hint={t('Drag, click or paste to add', '拖拽、点击或粘贴添加')}
            />
            <p className="mt-2 text-[9.5px] leading-relaxed text-faint">
              {t(
                'Drag a thumbnail onto another image, or click to append it.',
                '把缩略图拖到其他图片上，或点击追加。',
              )}
            </p>

            {sources.length > 0 ? (
              <div className="mt-3 grid max-h-[340px] grid-cols-4 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-6 lg:max-h-[430px] lg:grid-cols-2">
                {sources.map((source) => (
                  <button
                    key={source.id}
                    type="button"
                    draggable
                    onDragStart={(event) => onTrayDragStart(event, source)}
                    onDragEnd={clearTrayDrag}
                    onClick={() => addTile(source)}
                    className="group min-w-0 overflow-hidden rounded-lg border border-line bg-sunken/30 text-left transition-colors hover:border-accent/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    title={t(`Add ${source.name} to the canvas`, `把 ${source.name} 加入画布`)}
                  >
                    <span className="flex aspect-square items-center justify-center overflow-hidden">
                      <img
                        src={source.previewUrl}
                        alt=""
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="block truncate px-1.5 py-1 text-[9.5px] text-faint">
                      {source.name}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}

            <p
              role="status"
              aria-live="polite"
              className="mt-3 flex min-h-[18px] items-center gap-1.5 text-[9.5px] leading-snug text-faint"
            >
              {selectedSource ? (
                <>
                  <CheckIcon size={10} className="shrink-0 text-accent" />
                  <span className="truncate" title={selectedSource.name}>
                    <span className="text-muted">{t('Selected:', '已选中：')}</span>{' '}
                    <span className="text-ink-soft">{selectedSource.name}</span>
                  </span>
                </>
              ) : (
                t(
                  'Select an image on the canvas to remove it.',
                  '在画布上点击图片即可选中，再进行删除。',
                )
              )}
            </p>

            {isLoading ? (
              <p role="status" className="mt-3 flex items-center gap-2 text-[10px] text-muted">
                <SpinnerIcon size={12} className="text-accent" />
                {t('Reading images', '正在读取图片')}
              </p>
            ) : null}
          </div>
        </section>

        <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
            <div>
              <h2 className="text-[12px] font-medium text-ink">
                {t('Collage canvas', '拼图画布')}
              </h2>
              <p className="mt-0.5 font-mono text-[9px] text-faint">
                {tiles.length > 0
                  ? `${bounds.width} × ${bounds.height} · ${t('transparent PNG', '透明 PNG')}`
                  : t('Transparent PNG · edge-aligned', '透明 PNG · 边沿对齐')}
              </p>
            </div>
            <Button
              size="sm"
              icon={<DownloadIcon size={13} />}
              loading={isExporting}
              disabled={tiles.length === 0 || isExporting}
              aria-describedby={tiles.length === 0 ? canvasHintId : undefined}
              onClick={() => void exportCollage()}
            >
              {t('Continue to export', '继续导出')}
            </Button>
          </div>

          <div className="p-4 sm:p-6">
            <div
              ref={hostRef}
              className="checkerboard relative flex min-h-[380px] w-full items-center justify-center overflow-hidden rounded-xl border border-line p-8 sm:p-12"
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                setDragOver(true);
                if (draggingSourceId && tiles.length > 0) {
                  const source = sourceMap.get(draggingSourceId);
                  if (source) {
                    const hover = resolveHover(event.clientX, event.clientY, source);
                    setHover(hover);
                  }
                }
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setDragOver(false);
                  setHover(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragOver(false);
                const files = Array.from(event.dataTransfer.files ?? []);
                if (files.length > 0) {
                  void addImages(files);
                  clearTrayDrag();
                  return;
                }
                const sourceId = draggingSourceId || event.dataTransfer.getData(DRAG_TYPE);
                const source = sourceId ? sourceMap.get(sourceId) : null;
                if (!source) {
                  clearTrayDrag();
                  return;
                }
                if (tiles.length === 0) {
                  addTile(source);
                } else if (hoverRef.current?.valid) {
                  addTileWithPlacement(source, hoverRef.current);
                } else if (hoverRef.current) {
                  toast.push(
                    t(
                      'That edge would overlap another image. Choose a different area.',
                      '该边会与其他图片重叠，请换一个区域。',
                    ),
                    'error',
                  );
                } else {
                  toast.push(
                    t(
                      'Drop the image on one of the four areas of another image.',
                      '请把图片放到另一张图片的四个区域之一。',
                    ),
                    'error',
                  );
                }
                clearTrayDrag();
              }}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget) {
                  setSelectedTileId(null);
                }
              }}
            >
              {tiles.length > 0 ? (
                <div
                  ref={stageRef}
                  className={cn(
                    'relative overflow-visible',
                    dragOver && 'ring-2 ring-accent ring-offset-2 ring-offset-surface',
                  )}
                  style={{
                    width: Math.max(1, bounds.width * viewScale),
                    height: Math.max(1, bounds.height * viewScale),
                  }}
                >
                  {tileSources.map(({ tile, source }) => {
                    const isSelected = tile.id === selectedTileId;
                    const isDragged = tile.id === draggingTileId;
                    return (
                      <div
                        key={tile.id}
                        role="button"
                        tabIndex={0}
                        aria-pressed={isSelected}
                        aria-label={t(
                          `Select ${source.name} on canvas`,
                          `选中画布上的 ${source.name}`,
                        )}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            setSelectedTileId(tile.id);
                          }
                        }}
                        onPointerDown={(event) => {
                          if (event.button !== 0) return;
                          event.preventDefault();
                          event.stopPropagation();
                          setSelectedTileId(tile.id);
                          dragRef.current = {
                            tileId: tile.id,
                            startX: event.clientX,
                            startY: event.clientY,
                          };
                          setDraggingTileId(tile.id);
                          setDragOffset({ x: 0, y: 0 });
                          setHover(null);
                        }}
                        className={cn(
                          'absolute touch-none select-none overflow-hidden',
                          isDragged
                            ? 'z-20 cursor-grabbing opacity-90'
                            : isSelected
                              ? 'z-[3] cursor-grab'
                              : cn(
                                  'cursor-grab',
                                  selectedTileId &&
                                    !draggingTileId &&
                                    !draggingSourceId &&
                                    'opacity-70',
                                ),
                        )}
                        style={{
                          left: (tile.x - bounds.minX) * viewScale,
                          top: (tile.y - bounds.minY) * viewScale,
                          width: tile.width * viewScale,
                          height: tile.height * viewScale,
                          transform: isDragged
                            ? `translate(${dragOffset.x}px, ${dragOffset.y}px)`
                            : undefined,
                        }}
                      >
                        <img
                          src={source.previewUrl}
                          alt=""
                          draggable={false}
                          className="h-full w-full select-none object-fill"
                        />
                        {isSelected && !isDragged ? (
                          <>
                            <span className="pointer-events-none absolute inset-0 z-[4] border-[3px] border-accent shadow-[inset_0_0_0_1px_rgba(255,255,255,0.8)]" />
                            {tile.width * viewScale >= 56 && tile.height * viewScale >= 34 ? (
                              <span className="pointer-events-none absolute left-1.5 top-1.5 z-[5] inline-flex items-center gap-1 rounded-full bg-ink px-1.5 py-0.5 text-[8px] font-medium text-paper shadow-sm">
                                <CheckIcon size={8} />
                                {t('Selected', '已选中')}
                              </span>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                  {showEdgeHints ? (
                    <div className="pointer-events-none absolute inset-0 z-30">
                      {tileSources.map(({ tile }) => {
                        if (tile.id === draggingTileId) return null;
                        const active = hoverTarget?.targetId === tile.id ? hoverTarget : null;
                        return (
                          <div
                            key={`edge-${tile.id}`}
                            className="absolute"
                            style={{
                              left: (tile.x - bounds.minX) * viewScale,
                              top: (tile.y - bounds.minY) * viewScale,
                              width: tile.width * viewScale,
                              height: tile.height * viewScale,
                            }}
                          >
                            <EdgeOverlay
                              activeEdge={active?.edge ?? null}
                              valid={active?.valid ?? true}
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 px-6 text-center">
                  <span className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-faint">
                    <ImagePlusIcon size={18} />
                  </span>
                  <p id={canvasHintId} className="text-[11px] text-muted">
                    {sources.length === 0
                      ? t(
                          'Add images to the left to start a collage.',
                          '先从左侧添加图片，再开始拼图。',
                        )
                      : t(
                          'Drag a thumbnail here, or click it to place an image.',
                          '把缩略图拖到这里，或点击缩略图放入图片。',
                        )}
                  </p>
                </div>
              )}

              {selectedTile && !isExporting ? (
                <Button
                  className="absolute bottom-3 right-3 z-40 border border-danger/25 bg-surface/95 shadow-panel backdrop-blur-sm hover:bg-danger/10 sm:bottom-4 sm:right-4"
                  variant="danger"
                  size="sm"
                  icon={<TrashIcon size={13} />}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={removeSelectedTile}
                >
                  {t('Remove selected image', '删除选中的图片')}
                </Button>
              ) : null}
            </div>
          </div>

          {exportProgress ? (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[42px] items-center border-t border-line px-4 py-2.5 text-[10px] text-faint sm:px-5"
            >
              <span className="flex items-center gap-2 text-muted">
                <SpinnerIcon size={12} className="text-accent" />
                {exportProgress}
              </span>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
