import { useEffect, useRef, useState } from 'react';
import { warpQuadToImageData, type Point } from '../../lib/crop/geometry';
import { t } from '../../lib/i18n';

interface RectifyPreviewProps {
  previewUrl: string;
  corners: Point[];
  outputWidth: number;
  outputHeight: number;
  valid: boolean;
}

const PREVIEW_MAX_WIDTH = 480;

export function RectifyPreview({
  previewUrl,
  corners,
  outputWidth,
  outputHeight,
  valid,
}: RectifyPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceRef = useRef<ImageData | null>(null);
  const [sourceReady, setSourceReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    sourceRef.current = null;
    setSourceReady(false);

    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const offscreen = new OffscreenCanvas(width, height);
      const context = offscreen.getContext('2d', { willReadFrequently: true });
      if (!context) return;
      context.drawImage(image, 0, 0, width, height);
      sourceRef.current = context.getImageData(0, 0, width, height);
      setSourceReady(true);
    };
    image.src = previewUrl;
    return () => {
      cancelled = true;
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!sourceReady || !valid || outputWidth <= 0 || outputHeight <= 0) return;
    const timer = window.setTimeout(() => {
      const source = sourceRef.current;
      const canvas = canvasRef.current;
      if (!source || !canvas) return;
      const width = Math.max(2, Math.min(PREVIEW_MAX_WIDTH, outputWidth));
      const height = Math.max(2, Math.round((width * outputHeight) / outputWidth));
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return;
      try {
        const warped = warpQuadToImageData(source, corners, width, height);
        context.putImageData(warped, 0, 0);
      } catch {
        context.clearRect(0, 0, width, height);
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [sourceReady, corners, outputWidth, outputHeight, valid]);

  return (
    <div className="relative flex h-[152px] items-center justify-center overflow-hidden rounded-xl border border-line bg-sunken">
      {valid && sourceReady ? (
        <canvas
          ref={canvasRef}
          role="img"
          className="block h-auto max-h-[152px] w-auto max-w-full"
          aria-label={t('Perspective correction preview', '透视校正预览')}
        />
      ) : (
        <span className="text-[10.5px] text-faint">
          {valid ? t('Generating preview', '正在生成预览') : t('Preview unavailable', '预览不可用')}
        </span>
      )}
    </div>
  );
}
