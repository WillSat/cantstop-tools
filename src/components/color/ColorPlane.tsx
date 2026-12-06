import { useRef } from 'react';
import type { HslColor } from '../../lib/color';
import { hslToHex } from '../../lib/color';
import { t } from '../../lib/i18n';

const COLUMNS = 24;
const ROWS = 18;
const WIDTH = 240;
const HEIGHT = 180;

interface ColorPlaneProps {
  hsl: HslColor;
  onChange: (hsl: HslColor) => void;
}

export function ColorPlane({ hsl, onChange }: ColorPlaneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const markerX = hsl.s * WIDTH;
  const markerY = (1 - hsl.l) * HEIGHT;
  const currentHex = hslToHex(hsl);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const s = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const l = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    onChange({ ...hsl, s, l });
  };

  return (
    <div
      ref={hostRef}
      role="group"
      aria-label={t(
        'Saturation and lightness plane for the current hue. Drag to change the color.',
        '当前色相的饱和度与明度分布图，拖动可改变颜色。',
      )}
      className="relative w-full cursor-crosshair touch-none overflow-hidden rounded-xl border border-line"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateFromPointer(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 1) return;
        updateFromPointer(event.clientX, event.clientY);
      }}
    >
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block h-auto w-full"
        aria-hidden="true"
      >
        {Array.from({ length: COLUMNS * ROWS }, (_, index) => {
          const column = index % COLUMNS;
          const row = Math.floor(index / COLUMNS);
          const saturation = (column + 0.5) / COLUMNS;
          const lightness = 1 - (row + 0.5) / ROWS;
          return (
            <rect
              key={index}
              x={(column * WIDTH) / COLUMNS}
              y={(row * HEIGHT) / ROWS}
              width={WIDTH / COLUMNS + 0.4}
              height={HEIGHT / ROWS + 0.4}
              fill={`hsl(${hsl.h}, ${((saturation * 1000) | 0) / 10}%, ${((lightness * 1000) | 0) / 10}%)`}
            />
          );
        })}
        <circle
          cx={markerX}
          cy={markerY}
          r={7}
          fill="rgba(0,0,0,0.28)"
        />
        <circle
          cx={markerX}
          cy={markerY}
          r={5.5}
          fill={currentHex}
          stroke="white"
          strokeWidth={2}
        />
      </svg>
      <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-surface/90 px-1.5 py-0.5 font-mono text-[8px] text-muted">
        S {Math.round(hsl.s * 100)} / L {Math.round(hsl.l * 100)}
      </span>
      <span className="pointer-events-none absolute left-2 top-2 font-mono text-[8px] text-surface mix-blend-difference">
        S →
      </span>
      <span className="pointer-events-none absolute right-2 top-2 font-mono text-[8px] text-surface mix-blend-difference">
        L ↑
      </span>
    </div>
  );
}
