import { useRef } from 'react';
import type { HslColor } from '../../lib/color';
import { normalizeHue } from '../../lib/color';

export interface HueWheelMarker {
  h: number;
  color: string;
  radius?: number;
  label?: string;
}

interface HueWheelProps {
  hsl: HslColor;
  markers?: HueWheelMarker[];
  onChangeHue?: (hue: number) => void;
  centerTop: string;
  centerBottom?: string;
  ariaLabel: string;
  showConnections?: boolean;
}

const SIZE = 200;
const CENTER = SIZE / 2;
const RADIUS = 86;

const SECTORS = Array.from({ length: 72 }, (_, index) => {
  const start = ((index * 5 - 90) * Math.PI) / 180;
  const end = (((index + 1) * 5 - 90) * Math.PI) / 180;
  const x1 = CENTER + Math.cos(start) * RADIUS;
  const y1 = CENTER + Math.sin(start) * RADIUS;
  const x2 = CENTER + Math.cos(end) * RADIUS;
  const y2 = CENTER + Math.sin(end) * RADIUS;
  return {
    d: `M ${CENTER} ${CENTER} L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 0 1 ${x2} ${y2} Z`,
    color: `hsl(${index * 5 + 2.5}, 100%, 50%)`,
    label: `${index * 5}°`,
  };
});

export function HueWheel({
  hsl,
  markers,
  onChangeHue,
  centerTop,
  centerBottom,
  ariaLabel,
  showConnections = false,
}: HueWheelProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const visibleMarkers: HueWheelMarker[] =
    markers && markers.length > 0
      ? markers
      : [
          {
            h: hsl.h,
            color: `hsl(${hsl.h}, ${hsl.s * 100}%, ${hsl.l * 100}%)`,
            radius: 36 + hsl.s * 44,
          },
        ];

  const markerPoint = (marker: HueWheelMarker) => {
    const radius = marker.radius ?? 74;
    const angle = ((normalizeHue(marker.h) - 90) * Math.PI) / 180;
    return {
      x: CENTER + Math.cos(angle) * radius,
      y: CENTER + Math.sin(angle) * radius,
    };
  };

  const updateHue = (clientX: number, clientY: number) => {
    const host = hostRef.current;
    if (!host || !onChangeHue) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = ((clientX - rect.left) / rect.width) * SIZE;
    const y = ((clientY - rect.top) / rect.height) * SIZE;
    const angle = (Math.atan2(y - CENTER, x - CENTER) * 180) / Math.PI + 90;
    onChangeHue(normalizeHue(angle));
  };

  const points = visibleMarkers.map(markerPoint);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={ariaLabel}
      className={`mx-auto aspect-square w-full max-w-[320px] ${
        onChangeHue ? 'cursor-crosshair touch-none' : ''
      }`}
      onPointerDown={(event) => {
        if (!onChangeHue || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        updateHue(event.clientX, event.clientY);
      }}
      onPointerMove={(event) => {
        if (!onChangeHue || event.buttons !== 1) return;
        updateHue(event.clientX, event.clientY);
      }}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block h-full w-full">
        <circle cx={CENTER} cy={CENTER} r={RADIUS + 2} fill="rgba(0,0,0,0.035)" />
        {SECTORS.map((sector) => (
          <path
            key={sector.label}
            d={sector.d}
            fill={sector.color}
            stroke="rgba(255,255,255,0.12)"
            strokeWidth={0.35}
          >
            <title>{sector.label}</title>
          </path>
        ))}
        {showConnections && points.length > 1 ? (
          <polygon
            points={points.map((point) => `${point.x},${point.y}`).join(' ')}
            fill="none"
            stroke="rgba(255,255,255,0.8)"
            strokeWidth={1.2}
            strokeDasharray="3 3"
            opacity={0.8}
          />
        ) : null}
        {onChangeHue || markers?.length ? (
          <>
            {onChangeHue
              ? points
                  .slice(0, 1)
                  .map((point, index) => (
                    <line
                      key={`line-${index}`}
                      x1={CENTER}
                      y1={CENTER}
                      x2={point.x}
                      y2={point.y}
                      stroke="rgba(255,255,255,0.75)"
                      strokeWidth={1}
                    />
                  ))
              : null}
            {visibleMarkers.map((marker, index) => {
              const point = points[index];
              return (
                <g key={`marker-${index}`}>
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={7.5}
                    fill="white"
                    stroke="rgba(0,0,0,0.25)"
                    strokeWidth={1}
                  />
                  <circle
                    cx={point.x}
                    cy={point.y}
                    r={5.5}
                    fill={marker.color}
                    stroke="rgba(0,0,0,0.18)"
                    strokeWidth={1}
                  >
                    {marker.label ? <title>{marker.label}</title> : null}
                  </circle>
                </g>
              );
            })}
          </>
        ) : null}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={29}
          fill="rgba(255,255,255,0.94)"
          stroke="rgba(0,0,0,0.08)"
        />
        <text
          x={CENTER}
          y={centerBottom ? CENTER - 1 : CENTER + 3}
          textAnchor="middle"
          fill="#1B1A16"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize={9}
        >
          {centerTop}
        </text>
        {centerBottom ? (
          <text
            x={CENTER}
            y={CENTER + 11}
            textAnchor="middle"
            fill="#6B655A"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            fontSize={8}
          >
            {centerBottom}
          </text>
        ) : null}
      </svg>
    </div>
  );
}
