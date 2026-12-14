import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import {
  adjustCropRect,
  clamp,
  type CropMode,
  type CropRect,
  type Handle,
  type PixelRect,
  type Point,
} from '../../lib/crop/geometry';

interface ImageStageProps {
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
  mode: CropMode;
  crop: CropRect;
  ratio: number | null;
  corners: Point[];
  disabled?: boolean;
  onCropChange: (crop: CropRect) => void;
  onCornersChange: (corners: Point[]) => void;
}

interface CropDrag {
  handle: Handle;
  startX: number;
  startY: number;
  rect: PixelRect;
  displayWidth: number;
  displayHeight: number;
  ratio: number | null;
}

interface CornerDrag {
  index: number;
}

const HANDLES: Array<{
  id: Exclude<Handle, 'move'>;
  anchorX: number;
  anchorY: number;
  cursor: string;
  edge: boolean;
}> = [
  { id: 'nw', anchorX: 0, anchorY: 0, cursor: 'nwse-resize', edge: false },
  { id: 'n', anchorX: 0.5, anchorY: 0, cursor: 'ns-resize', edge: true },
  { id: 'ne', anchorX: 1, anchorY: 0, cursor: 'nesw-resize', edge: false },
  { id: 'e', anchorX: 1, anchorY: 0.5, cursor: 'ew-resize', edge: true },
  { id: 'se', anchorX: 1, anchorY: 1, cursor: 'nwse-resize', edge: false },
  { id: 's', anchorX: 0.5, anchorY: 1, cursor: 'ns-resize', edge: true },
  { id: 'sw', anchorX: 0, anchorY: 1, cursor: 'nesw-resize', edge: false },
  { id: 'w', anchorX: 0, anchorY: 0.5, cursor: 'ew-resize', edge: true },
];

export function ImageStage({
  previewUrl,
  previewWidth,
  previewHeight,
  mode,
  crop,
  ratio,
  corners,
  disabled = false,
  onCropChange,
  onCornersChange,
}: ImageStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === 'undefined' ? 800 : window.innerHeight,
  );
  const cropDragRef = useRef<CropDrag | null>(null);
  const cornerDragRef = useRef<CornerDrag | null>(null);
  const latestRef = useRef({
    crop,
    corners,
    previewWidth,
    previewHeight,
    onCropChange,
    onCornersChange,
  });
  latestRef.current = { crop, corners, previewWidth, previewHeight, onCropChange, onCornersChange };

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const measure = () => setStageWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const padding = stageWidth > 0 && stageWidth < 640 ? 20 : 28;
  const availableWidth = Math.max(0, stageWidth - padding * 2);
  const maxImageHeight = Math.max(160, Math.min(600, viewportHeight * 0.58) - padding * 2);
  const scale =
    availableWidth > 0 && maxImageHeight > 0
      ? Math.min(availableWidth / previewWidth, maxImageHeight / previewHeight)
      : 0;
  const displayWidth = Math.max(1, Math.floor(previewWidth * scale));
  const displayHeight = Math.max(1, Math.floor(previewHeight * scale));

  const stopCropDrag = useCallback(() => {
    cropDragRef.current = null;
    document.body.style.removeProperty('user-select');
    window.removeEventListener('pointermove', handleCropMove);
    window.removeEventListener('pointerup', stopCropDrag);
    window.removeEventListener('pointercancel', stopCropDrag);
  }, []);

  const handleCropMove = useCallback((event: PointerEvent) => {
    const drag = cropDragRef.current;
    if (!drag) return;
    event.preventDefault();
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const next = adjustCropRect(
      {
        start: drag.rect,
        handle: drag.handle,
        displayWidth: drag.displayWidth,
        displayHeight: drag.displayHeight,
        ratio: drag.ratio,
      },
      dx,
      dy,
    );
    latestRef.current.onCropChange({
      x: next.x / drag.displayWidth,
      y: next.y / drag.displayHeight,
      w: next.w / drag.displayWidth,
      h: next.h / drag.displayHeight,
    });
  }, []);

  const startCropDrag = useCallback(
    (event: ReactPointerEvent, handle: Handle) => {
      if (disabled || displayWidth <= 1) return;
      event.preventDefault();
      event.stopPropagation();
      const { crop: currentCrop } = latestRef.current;
      cropDragRef.current = {
        handle,
        startX: event.clientX,
        startY: event.clientY,
        rect: {
          x: currentCrop.x * displayWidth,
          y: currentCrop.y * displayHeight,
          w: currentCrop.w * displayWidth,
          h: currentCrop.h * displayHeight,
        },
        displayWidth,
        displayHeight,
        ratio: mode === 'calibration' ? null : ratio,
      };
      document.body.style.userSelect = 'none';
      window.addEventListener('pointermove', handleCropMove, { passive: false });
      window.addEventListener('pointerup', stopCropDrag);
      window.addEventListener('pointercancel', stopCropDrag);
    },
    [disabled, displayWidth, displayHeight, mode, ratio, handleCropMove, stopCropDrag],
  );

  useEffect(() => {
    return () => {
      window.removeEventListener('pointermove', handleCropMove);
      window.removeEventListener('pointerup', stopCropDrag);
      window.removeEventListener('pointercancel', stopCropDrag);
      document.body.style.removeProperty('user-select');
    };
  }, [handleCropMove, stopCropDrag]);

  const stopCornerDrag = useCallback(() => {
    cornerDragRef.current = null;
    window.removeEventListener('pointermove', handleCornerMove);
    window.removeEventListener('pointerup', stopCornerDrag);
    window.removeEventListener('pointercancel', stopCornerDrag);
  }, []);

  const handleCornerMove = useCallback(
    (event: PointerEvent) => {
      const drag = cornerDragRef.current;
      const stage = stageRef.current;
      if (!drag || !stage) return;
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      const x = clamp(
        (event.clientX - rect.left - (rect.width - displayWidth) / 2) / displayWidth,
        0.01,
        0.99,
      );
      const y = clamp(
        (event.clientY - rect.top - (rect.height - displayHeight) / 2) / displayHeight,
        0.01,
        0.99,
      );
      const next = latestRef.current.corners.map((corner, index) =>
        index === drag.index ? { x, y } : corner,
      );
      latestRef.current.onCornersChange(next);
    },
    [displayWidth, displayHeight],
  );

  const startCornerDrag = useCallback(
    (event: ReactPointerEvent, index: number) => {
      if (disabled) return;
      event.preventDefault();
      event.stopPropagation();
      cornerDragRef.current = { index };
      window.addEventListener('pointermove', handleCornerMove, { passive: false });
      window.addEventListener('pointerup', stopCornerDrag);
      window.addEventListener('pointercancel', stopCornerDrag);
    },
    [disabled, handleCornerMove, stopCornerDrag],
  );

  useEffect(() => {
    return () => {
      window.removeEventListener('pointermove', handleCornerMove);
      window.removeEventListener('pointerup', stopCornerDrag);
      window.removeEventListener('pointercancel', stopCornerDrag);
    };
  }, [handleCornerMove, stopCornerDrag]);

  const cropLeft = crop.x * displayWidth;
  const cropTop = crop.y * displayHeight;
  const cropWidth = crop.w * displayWidth;
  const cropHeight = crop.h * displayHeight;
  const quadPoints = corners
    .map(
      (corner) =>
        `${(corner.x * displayWidth).toFixed(2)},${(corner.y * displayHeight).toFixed(2)}`,
    )
    .join(' ');
  const quadPath = `M0 0H${displayWidth}V${displayHeight}H0Z M${quadPoints.replaceAll(',', ' ')}Z`;

  return (
    <div
      ref={stageRef}
      style={{ padding }}
      className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-[20px] border border-line bg-sunken/50"
      role="group"
      aria-label={t('Crop area', '图片裁剪区域')}
    >
      {displayWidth > 1 ? (
        <div
          className="checkerboard relative select-none overflow-hidden rounded-[2px] ring-1 ring-black/10"
          style={{ width: displayWidth, height: displayHeight }}
        >
          <img
            src={previewUrl}
            alt=""
            className="pointer-events-none size-full object-fill"
            draggable={false}
          />

          {mode === 'calibration' ? (
            <svg
              className="absolute inset-0 size-full touch-none"
              viewBox={`0 0 ${displayWidth} ${displayHeight}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d={quadPath} fill="rgba(10, 10, 8, 0.48)" fillRule="evenodd" stroke="none" />
              <polygon
                points={corners
                  .map(
                    (corner) =>
                      `${(corner.x * displayWidth).toFixed(2)},${(corner.y * displayHeight).toFixed(2)}`,
                  )
                  .join(' ')}
                fill="rgba(255,255,255,0.03)"
                stroke="rgba(255,255,255,0.92)"
                strokeWidth={1.5}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
              {corners.map((corner, index) => {
                const x = corner.x * displayWidth;
                const y = corner.y * displayHeight;
                return (
                  <g key={index}>
                    <circle
                      cx={x}
                      cy={y}
                      r={20}
                      fill="transparent"
                      className={disabled ? 'cursor-default' : 'cursor-grab'}
                      style={{ pointerEvents: 'all' }}
                      onPointerDown={(event) => startCornerDrag(event, index)}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={7}
                      fill="#ffffff"
                      stroke="rgba(20,20,16,0.3)"
                      strokeWidth={1}
                      style={{ pointerEvents: 'none' }}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={2}
                      fill="rgba(20,20,16,0.45)"
                      style={{ pointerEvents: 'none' }}
                    />
                  </g>
                );
              })}
            </svg>
          ) : (
            <div
              data-crop-box=""
              className={cn(
                'absolute z-10 touch-none border border-white/95',
                disabled ? 'cursor-default' : 'cursor-move',
              )}
              style={{
                left: cropLeft,
                top: cropTop,
                width: cropWidth,
                height: cropHeight,
                boxShadow: '0 0 0 9999px rgba(10, 10, 8, 0.5), 0 0 0 1px rgba(0,0,0,0.18)',
              }}
              onPointerDown={(event) => startCropDrag(event, 'move')}
            >
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
              </div>

              {HANDLES.map((handle) => {
                const left = cropWidth * handle.anchorX;
                const top = cropHeight * handle.anchorY;
                return (
                  <span
                    key={handle.id}
                    data-handle={handle.id}
                    className="absolute z-20 flex size-9 touch-none items-center justify-center"
                    style={{
                      left,
                      top,
                      transform: 'translate(-50%, -50%)',
                      cursor: disabled ? 'default' : handle.cursor,
                    }}
                    onPointerDown={(event) => startCropDrag(event, handle.id)}
                  >
                    <span
                      className={cn(
                        'block rounded-[2px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.45)] ring-1 ring-black/25',
                        handle.edge
                          ? handle.id === 'n' || handle.id === 's'
                            ? 'h-1.5 w-5 rounded-full'
                            : 'h-5 w-1.5 rounded-full'
                          : 'size-3',
                      )}
                    />
                  </span>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
