import type { Ref } from 'react';
import {
  chartScale,
  dashes,
  linePath,
  type ChartData,
  type ChartType,
  type SeriesStyle,
} from '../../lib/chart';
import { t } from '../../lib/i18n';

function shorten(value: string, limit: number) {
  let width = 0,
    result = '';
  for (const ch of value) {
    width += ch.charCodeAt(0) > 255 ? 2 : 1;
    if (width > limit) return result + '…';
    result += ch;
  }
  return result;
}

function Marker({ x, y, style }: { x: number; y: number; style: SeriesStyle }) {
  const { marker, color } = style;
  if (!marker) return null;
  return (
    <g transform={'translate(' + x + ' ' + y + ')'} fill="white" stroke={color} strokeWidth="2.5">
      {marker === 1 ? (
        <circle r="4" />
      ) : marker === 2 ? (
        <rect x="-4" y="-4" width="8" height="8" />
      ) : (
        <path d={marker === 3 ? 'M0 -6L5 4H-5Z' : 'M0 -6L5 0L0 6L-5 0Z'} />
      )}
    </g>
  );
}

interface PlotProps {
  ref: Ref<SVGSVGElement>;
  data: ChartData;
  type: ChartType;
  heading: string;
  styles: SeriesStyle[];
  column: number;
}
export function ChartPlot({ ref, data, type, heading, styles, column }: PlotProps) {
  const { names, labels, rows } = data;
  const bars = type === 'bar',
    pie = type === 'pie';
  const series = pie ? labels : names;
  const top = heading ? 82 : 42;
  const bottom = top + 314;
  const height = bottom + 90 + Math.ceil(series.length / 3) * 32;
  const { min, max, ticks } = chartScale(rows, bars);
  const left = 108,
    right = 796,
    band = (right - left) / rows.length;
  const x = (i: number) =>
    bars || rows.length === 1
      ? left + (i + 0.5) * band
      : left + (i * (right - left)) / (rows.length - 1);
  const y = (n: number) => bottom - ((n - min) / (max - min)) * (bottom - top);
  const values = rows.map((row) => row[column] ?? 0);
  const total = values.reduce((a, b) => a + b, 0);
  const step = Math.ceil(labels.length / 7);
  const tickText = ticks.map((n) => (String(n).length > 10 ? n.toExponential(3) : String(n)));
  return (
    <svg
      ref={ref}
      role="img"
      aria-label={heading || t('Chart preview', '图表预览')}
      className="h-auto w-full"
      width="840"
      height={height}
      viewBox={'0 0 840 ' + height}
      fill="#273533"
      fontFamily="system-ui,sans-serif"
      fontSize="16"
    >
      <rect width="100%" height="100%" fill="white" />
      {heading && (
        <text x="420" y="43" textAnchor="middle" fontSize="25" fontWeight="600">
          {shorten(heading, 48)}
        </text>
      )}
      {series.map((name, j) => {
        const style = styles[j];
        return (
          <g
            key={j}
            transform={
              'translate(' +
              (35 + (j % 3) * 264) +
              ' ' +
              (bottom + 72 + Math.floor(j / 3) * 32) +
              ')'
            }
          >
            <title>{name}</title>
            {type === 'line' ? (
              <>
                <path
                  d="M0 0H46"
                  stroke={style.color}
                  strokeDasharray={dashes[style.dash] || undefined}
                  strokeWidth="3"
                />
                <Marker x={23} y={0} style={style} />
              </>
            ) : (
              <rect x="22" y="-8" width="16" height="16" rx="3" fill={style.color} />
            )}
            <text x="55" y="5">
              {shorten(name, pie ? 12 : 19)}
              {pie ? '  ' + ((100 * values[j]) / total).toFixed(1) + '%' : ''}
            </text>
          </g>
        );
      })}
      {pie ? (
        values.map((v, j) => {
          if (!v) return null;
          const start = values.slice(0, j).reduce((a, b) => a + b, 0) / total;
          const coord = (fraction: number) =>
            [Math.sin(fraction * Math.PI * 2) * 158, -Math.cos(fraction * Math.PI * 2) * 158].join(
              ' ',
            );
          return (
            <g
              key={j}
              transform={'translate(420 ' + (top + 157) + ')'}
              fill={styles[j].color}
              stroke="white"
              strokeWidth="2"
            >
              <title>{labels[j] + ' · ' + v}</title>
              {v === total ? (
                <circle r="158" />
              ) : (
                <path
                  d={
                    'M0 0L' +
                    coord(start) +
                    'A158 158 0 ' +
                    (v > total / 2 ? 1 : 0) +
                    ' 1 ' +
                    coord(start + v / total) +
                    'Z'
                  }
                />
              )}
            </g>
          );
        })
      ) : (
        <>
          {ticks.map((n, i) => (
            <g key={i}>
              <line
                x1={left}
                x2={right}
                y1={y(n)}
                y2={y(n)}
                stroke={n === 0 ? '#96a6a0' : '#dfe5e3'}
              />
              <text x={left - 12} y={y(n) + 5} textAnchor="end" fontSize="14" fill="#546663">
                {tickText[i]}
              </text>
            </g>
          ))}
          {labels.map(
            (name, i) =>
              i % step === 0 && (
                <text
                  key={i}
                  x={x(i)}
                  y={bottom + 32}
                  textAnchor="middle"
                  fill="#546663"
                  fontSize="14"
                >
                  <title>{name}</title>
                  {shorten(name, 9)}
                </text>
              ),
          )}
          {names.map((name, j) => {
            const style = styles[j];
            const points = rows.map((row, i): [number, number] | null =>
              row[j] === null ? null : [x(i), y(row[j])],
            );
            return (
              <g key={j}>
                {!bars && (
                  <path
                    d={linePath(points, style.curve)}
                    fill="none"
                    stroke={style.color}
                    strokeDasharray={dashes[style.dash] || undefined}
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                )}
                {points.map((p, i) => {
                  if (!p) return null;
                  const width = Math.min(60, (band * 0.78) / names.length);
                  const alone = !points[i - 1] && !points[i + 1];
                  return (
                    <g key={i}>
                      <title>{labels[i] + ' · ' + name + ' · ' + rows[i][j]}</title>
                      {bars ? (
                        <rect
                          x={p[0] + (j - names.length / 2) * width}
                          y={Math.min(p[1], y(0))}
                          width={width * 0.92}
                          height={Math.abs(p[1] - y(0))}
                          fill={style.color}
                        />
                      ) : (
                        <>
                          {alone ? (
                            <circle cx={p[0]} cy={p[1]} r="4" fill={style.color} />
                          ) : (
                            i % Math.ceil(points.length / 40) === 0 && (
                              <Marker x={p[0]} y={p[1]} style={style} />
                            )
                          )}
                          <circle cx={p[0]} cy={p[1]} r="7" fill="transparent" />
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}
