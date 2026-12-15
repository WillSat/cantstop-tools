import { useCallback, useState } from 'react';
import { t } from '../../lib/i18n';
import { SwapIcon } from '../icons';

interface ComparisonProps {
  original: File;
  resultUrl: string;
  thumbnail: string | null;
}

function attachOriginal(image: HTMLImageElement, file: File) {
  const url = URL.createObjectURL(file);
  image.src = url;
  return () => URL.revokeObjectURL(url);
}

export function Comparison({ original, resultUrl, thumbnail }: ComparisonProps) {
  const attach = useCallback(
    (img: HTMLImageElement | null) => (img ? attachOriginal(img, original) : undefined),
    [original],
  );
  const [position, setPosition] = useState(50);
  const [fallback, setFallback] = useState(false);
  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <div className="relative isolate max-w-full overflow-hidden rounded-lg">
        <img
          src={resultUrl}
          alt={t('Upscaled result', '放大结果')}
          className="max-h-[520px] max-w-full"
          draggable={false}
        />
        <div
          className="checkerboard absolute inset-0"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        >
          {fallback ? (
            thumbnail && (
              <img
                alt={t('Source thumbnail', '原图缩略图')}
                src={thumbnail}
                className="size-full"
              />
            )
          ) : (
            <img
              alt={t('Source image', '原始图片')}
              className="size-full"
              ref={attach}
              onError={() => setFallback(true)}
            />
          )}
        </div>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_3px_#000] "
          style={{ left: `${position}%` }}
        >
          <span className="absolute top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black shadow-md">
            <SwapIcon size={15} />
          </span>
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={position}
          aria-label={t('Original image coverage', '原图显示比例')}
          aria-valuetext={t(`Original ${position}%`, `原图 ${position}%`)}
          onChange={(e) => setPosition(e.currentTarget.valueAsNumber)}
          className="comparison-range absolute inset-0 m-0 size-full cursor-ew-resize touch-pan-y appearance-none bg-transparent"
        />
      </div>
      <span className="text-xs text-muted">
        {fallback
          ? t('Source preview unavailable at full resolution', '原图无法以完整分辨率预览')
          : t('Original on the left · Result on the right', '左侧原图 · 右侧结果')}
      </span>
    </div>
  );
}
