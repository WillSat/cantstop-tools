import { useId, useRef, useLayoutEffect, type Ref } from 'react';
import { fontFamily } from '../../lib/chartFonts';
import { dashes } from '../../lib/chart';
import {
  features,
  plotLayout,
  type Figure,
  type PlotData,
  type Annotation,
} from '../../lib/chartFigure';
import { formatTick, formatTicks } from '../../lib/chartStats';
import { symbols } from '../../lib/chartSymbols';
import { t } from '../../lib/i18n';
import { clamp } from '../../lib/utils';
import { Marker } from './ChartIcons';
import { PlotMarks } from './PlotMarks';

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
type PanelProps = { f: Figure; d: PlotData; top: number; bottom: number };

function Circular({ f, d, top, bottom }: PanelProps) {
  const total = d.slices.reduce((a, b) => a + b, 0);
  const radius = Math.min(380, (bottom - top) / 2);
  const pos = (frac: number, r: number) =>
    [Math.sin(frac * Math.PI * 2) * r, -Math.cos(frac * Math.PI * 2) * r].join(' ');
  const hole = f.type === 'donut' ? (radius * f.hole) / 100 : 0;
  return (
    <g transform={`translate(420 ${top + radius})`}>
      {d.slices.map((v, j) => {
        if (!v) return null;
        const a = d.slices.slice(0, j).reduce((x, y) => x + y, 0) / total,
          b = a + v / total;
        const arc = (start: number, end: number, r: number, reverse = 0) =>
          'L' +
          pos(start, r) +
          'A' +
          r +
          ' ' +
          r +
          ' 0 ' +
          (v > total / 2 ? 1 : 0) +
          ' ' +
          (1 - reverse) +
          ' ' +
          pos(end, r);
        return (
          <g key={j} fill={d.styles[j].color} opacity={d.styles[j].opacity / 100}>
            <title>{d.labels[j] + ' · ' + v}</title>
            {v === total ? (
              <circle
                r={(radius + hole) / 2}
                fill="none"
                stroke={d.styles[j].color}
                strokeWidth={radius - hole}
              />
            ) : (
              <path
                d={
                  'M' +
                  pos(a, radius) +
                  arc(a, b, radius) +
                  (hole ? arc(b, a, hole, 1) : 'L0 0') +
                  'Z'
                }
                stroke="white"
                strokeWidth="2"
              />
            )}
            {f.labels && v / total > 0.055 && (
              <text
                transform={'translate(' + pos((a + b) / 2, (radius + hole) * 0.55) + ')'}
                textAnchor="middle"
                dy=".35em"
                fill="white"
              >
                {d.valueLabels.get(v)}
              </text>
            )}
          </g>
        );
      })}
      {hole > 48 && (
        <text
          textAnchor="middle"
          dy=".35em"
          fontWeight="600"
          fontSize={Math.min(f.fontSize * 1.4, (hole * 2.6) / formatTick(total).length)}
        >
          {formatTick(total)}
        </text>
      )}
    </g>
  );
}

const ramps = [
  ['#f0f6fa', '#bcdce6', '#5da8bb', '#267596', '#183f6d'],
  ['#375a9e', '#8ab6de', '#faf8f3', '#ecab88', '#b03339'],
  ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'],
  ['#ffffff', '#bbbbbb', '#888888', '#555555', '#111111'],
];
function Heatmap({ f, d, top, bottom }: PanelProps) {
  const values = d.columns.flat();
  let min = Math.min(...values),
    max = Math.max(...values);
  if (f.heatScale === 1) {
    max = Math.max(Math.abs(min), Math.abs(max));
    min = -max;
  }
  const stops = min === max ? [0.5] : [0, 0.25, 0.5, 0.75, 1];
  const labels = formatTicks(stops.map((v) => min + (max - min) * v));
  const colors = ramps[f.heatScale];
  const left = 138,
    w = 550 / d.names.length,
    h = (bottom - top) / d.rows.length;
  const scale = useId();
  const stride = Math.max(1, Math.ceil((f.fontSize * 1.25) / h));
  return (
    <>
      <defs>
        <linearGradient id={scale} x1="0%" y1="100%" x2="0%" y2="0%">
          {colors.map((color, i) => (
            <stop key={i} offset={i / 4} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <rect x={712} y={top} width="16" height={bottom - top} fill={`url(#${scale})`} />
      {stops.map((v, i) => (
        <text
          key={v}
          fontSize={Math.min(f.fontSize, 150 / labels[i].length)}
          x="736"
          y={bottom - v * (bottom - top)}
          dy=".35em"
        >
          {labels[i]}
        </text>
      ))}
      {d.names.map((name, j) => (
        <text key={j} x={left + (j + 0.5) * w} y={bottom + 27} textAnchor="middle">
          {shorten(name, w / (f.fontSize * 0.62) - 1)}
        </text>
      ))}
      {d.rows.map((row, i) => (
        <g key={i} transform={`translate(${left} ${top + i * h})`}>
          {i % stride === 0 && (
            <text x="-10" y={h / 2} dy=".35em" textAnchor="end">
              {shorten(d.labels[i], f.yTitle ? 7 : 10)}
            </text>
          )}
          {row.map((v, j) => {
            if (v === null) return null;
            const k = max === min ? 2 : 4 * ((v - min) / (max - min));
            const start = Math.floor(k);
            const rgb = [1, 3, 5].map((pos) => {
              const channel = (index: number) => parseInt(colors[index].slice(pos, pos + 2), 16);
              return Math.round(
                channel(start) + (channel(Math.min(4, start + 1)) - channel(start)) * (k - start),
              );
            });
            return (
              <g key={j}>
                <title>{d.labels[i] + ' · ' + d.names[j] + ' · ' + v}</title>
                <rect
                  x={j * w}
                  width={w}
                  height={h}
                  fill={'rgb(' + rgb.join(',') + ')'}
                  stroke="white"
                  strokeWidth={Math.min(h * 0.06, 1)}
                />
                {f.labels && h > f.fontSize && (
                  <text
                    x={(j + 0.5) * w}
                    y={h / 2}
                    dy=".35em"
                    textAnchor="middle"
                    fontSize={Math.min(f.fontSize, w / (d.valueLabels.get(v)!.length * 0.65))}
                    fill={rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 < 145 ? 'white' : '#182238'}
                  >
                    {d.valueLabels.get(v)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      ))}
    </>
  );
}

function Cartesian({ f, d, top, bottom, indices }: { indices: number[] } & PanelProps) {
  const id = useId();
  const { type, fontSize: fs } = f;
  const mode = features(type);
  const labels = mode.grouped ? d.names : d.labels;
  const banded = mode.grouped || !mode.xy || labels.length === 1;
  const yText = d.yAxis.labels;
  const tilt = f.tilt && !d.xAxis?.labels.some((label) => label.length * fs > 120);
  const left = Math.max(
      f.yTitle ? 86 : 55,
      (f.yTitle ? 54 : 24) + Math.max(...yText.map((v) => v.length)) * fs * 0.56,
    ),
    right =
      840 -
      Math.max(
        46,
        Math.max(0, ...(d.xAxis?.labels.map((text) => text.length) ?? [])) * fs * 0.31 + 8,
      );
  // Reserve space for end labels without changing the relative distances between ticks.
  const inset =
    f.labels && mode.xy
      ? Math.min(
          (right - left) * 0.14,
          Math.max(...indices.map((j) => d.styles[j].size)) * 1.4 +
            14 +
            fs * 0.6 * Math.max(2, ...Array.from(d.valueLabels.values(), (s) => s.length)),
        )
      : 0;
  const horizontal = (ratio: number) => left + inset + ratio * (right - left - 2 * inset);
  const band = (right - left) / labels.length;
  const y = (v: number) => bottom - d.yAxis.ratio(v) * (bottom - top);
  const x = (i: number) =>
    d.xAxis
      ? horizontal(d.xAxis.ratio(d.numeric[i]))
      : banded
        ? left + band * (i + 0.5)
        : horizontal(i / (labels.length - 1));
  const stride = Math.max(1, Math.ceil(labels.length / (tilt ? 15 : 9)));
  const ticks = d.xAxis
    ? d.xAxis.ticks.map((n, i) => ({
        px: horizontal(d.xAxis!.ratio(n)),
        text: d.xAxis!.labels[i],
      }))
    : labels.flatMap((s, i) => (i % stride ? [] : [{ px: x(i), text: s }]));
  const clip = mode.markers ? Math.max(...d.styles.map((s) => s.size)) * 1.5 + 2 : 0;
  const side = f.labels ? 40 : clip;
  const cap = tilt
    ? Math.floor(128 / fs)
    : Math.max(
        3,
        Math.min(
          banded ? 14 : Math.floor((840 - right) / (fs * 0.32)) - 1,
          (right - left) / ticks.length / (fs * 0.62) - 1,
        ),
      );
  const labelWidth = Math.max(...ticks.map(({ text }) => text.length)) * fs * 0.56;
  const tickStride =
    d.xAxis && !tilt
      ? Math.max(1, Math.ceil(((labelWidth + 10) * (ticks.length - 1)) / (right - left)))
      : 1;
  const yStride = Math.max(1, Math.ceil(((fs + 3) * (d.yAxis.ticks.length - 1)) / (bottom - top)));
  const ref = +f.reference;
  return (
    <>
      <defs>
        <clipPath id={id}>
          <rect
            x={left - side}
            y={top - clip - (f.labels ? 24 : 0)}
            width={right - left + 2 * side}
            height={bottom - top + 2 * clip + (f.labels ? 24 : 0)}
          />
        </clipPath>
      </defs>
      {d.yAxis.ticks.map((n, i) => (
        <g key={i}>
          {!!f.grid && (
            <path
              d={`M${left} ${y(n)}H${right}`}
              stroke={n === 0 ? '#a2acb3' : '#dce2e6'}
              strokeDasharray={f.grid === 3 ? '5 5' : undefined}
            />
          )}
          <path d={`M${left - 6} ${y(n)}h6`} stroke="#38464d" strokeWidth="1.4" />
          <text x={left - 12} y={y(n)} dy=".35em" textAnchor="end">
            {i % yStride === 0 ? yText[i] : null}
          </text>
        </g>
      ))}
      {ticks.map(({ px, text }, i) => (
        <g key={i}>
          {f.grid === 2 && <path d={`M${px} ${top}V${bottom}`} stroke="#dce2e6" />}
          <path d={`M${px} ${bottom}v6`} stroke="#38464d" strokeWidth="1.4" />
          <text
            transform={`translate(${px} ${bottom + fs + 11}) rotate(${tilt ? -40 : 0})`}
            textAnchor={tilt ? 'end' : 'middle'}
          >
            <title>{text}</title>
            {i % tickStride === 0 ? (d.xAxis ? text : shorten(text, cap)) : null}
          </text>
        </g>
      ))}
      {!!f.frame && (
        <path
          d={`M${left} ${top}V${bottom}H${right}` + (f.frame === 2 ? `V${top}Z` : '')}
          fill="none"
          stroke="#344149"
          strokeWidth="1.6"
        />
      )}
      {f.reference.trim() && (
        <path
          d={`M${left} ${y(ref)}H${right}`}
          stroke="#5d6470"
          strokeWidth="1.8"
          strokeDasharray="7 5"
        />
      )}
      <g clipPath={`url(#${id})`}>
        <PlotMarks
          f={f}
          d={d}
          x={x}
          y={y}
          grouped={mode.grouped}
          indices={indices}
          bounds={{ left, top, right, bottom }}
        />
      </g>
      {f.reference.trim() && f.referenceLabel && (
        <text
          x={right - 5}
          y={y(ref) - 7}
          textAnchor="end"
          paintOrder="stroke"
          stroke="white"
          strokeWidth={4}
        >
          {shorten(f.referenceLabel, 40)}
        </text>
      )}
    </>
  );
}

function Panel({ f, d, facet }: { f: Figure; d: PlotData; facet?: number }) {
  const mode = features(f.type),
    fs = f.fontSize;
  const legend = !mode.heat && !mode.grouped && facet === undefined && f.legend !== 2;
  const perRow = Math.min(fs > 19 || mode.circular ? 3 : 4, d.series.length);
  const legendRows = legend ? Math.ceil(d.series.length / perRow) : 0;
  const legendHeight = legendRows * (fs + 15);
  const title = facet === undefined ? f.heading : d.names[facet];
  const code = facet === undefined ? f.panel : String.fromCharCode(97 + facet);
  const header = (title || code ? 52 : 12) + (f.type === 'mean' ? fs + 10 : 0);
  const top = header + (f.legend === 0 ? legendHeight : 0) + (f.labels && !mode.heat ? 38 : 24);
  const bottom =
    f.height -
    (mode.circular ? 25 : fs + 34 + (f.xTitle ? fs + 13 : 0) + (f.tilt && !mode.heat ? 54 : 0)) -
    (f.legend === 1 ? legendHeight : 0);
  const indices = facet === undefined ? d.names.map((_, j) => j) : [facet];
  const slot = Math.min(
    760 / perRow,
    Math.max(145, ...d.series.map((s) => s.length * fs * 0.7 + (mode.circular ? 128 : 78))),
  );
  const total = d.slices.reduce((a, b) => a + b, 0);
  return (
    <>
      {code && (
        <text
          fontFamily={fontFamily(f, f.titleFont)}
          x="20"
          y="36"
          fontWeight="700"
          fontSize={fs * 1.5}
        >
          {shorten(code, 5)}
        </text>
      )}
      {title && (
        <text
          fontFamily={fontFamily(f, f.titleFont)}
          x="420"
          y="36"
          fontSize={fs * 1.36}
          fontWeight="600"
          textAnchor="middle"
        >
          {shorten(title, 640 / (fs * 0.85))}
        </text>
      )}
      {f.type === 'mean' && (
        <text x="420" y={header - 3} textAnchor="middle">
          {t('Mean ± ', '均值 ± ') + (f.error ? 'SEM' : 'SD')}
        </text>
      )}
      {legend &&
        d.series.map((s, j) => {
          const style = d.styles[j];
          const rowSize = Math.min(perRow, d.series.length - Math.floor(j / perRow) * perRow);
          const pos = ((j % perRow) - rowSize / 2) * slot;
          const text =
            shorten(s, (slot - (mode.circular ? 120 : 53)) / (fs * 0.6)) +
            (mode.circular ? '  ' + ((d.slices[j] / total) * 100).toFixed(1) + '%' : '');
          return (
            <g
              key={j}
              transform={`translate(${432 + pos} ${(f.legend === 0 ? header + 17 : f.height - legendHeight - 4) + Math.floor(j / perRow) * (fs + 15)})`}
            >
              <title>{s}</title>
              {mode.strokes || f.type === 'lollipop' ? (
                <>
                  {f.type !== 'scatter' && (
                    <path
                      d="M0 0H34"
                      stroke={style.color}
                      strokeWidth={style.width}
                      strokeDasharray={dashes[style.dash] || undefined}
                    />
                  )}
                  {mode.markers && (
                    <Marker
                      x={17}
                      y={0}
                      style={style}
                      required={f.type === 'scatter' || f.type === 'lollipop'}
                    />
                  )}
                </>
              ) : (
                <rect x="11" y="-8" width="16" height="16" rx="2" fill={style.color} />
              )}
              <text x="43" dy=".35em">
                {text}
              </text>
            </g>
          );
        })}
      {mode.circular ? (
        <Circular {...{ f, d, top, bottom }} />
      ) : (
        <>
          {mode.heat ? (
            <Heatmap {...{ f, d, top, bottom }} />
          ) : (
            <Cartesian {...{ f, d, top, bottom, indices }} />
          )}
          {f.xTitle && (
            <text
              x="430"
              y={f.height - 19 - (f.legend === 1 ? legendHeight : 0)}
              textAnchor="middle"
              fontFamily={fontFamily(f, f.axisFont)}
              fontSize={fs + 2}
            >
              {shorten(f.xTitle, 52)}
            </text>
          )}
          {f.yTitle && (
            <text
              transform={`translate(27 ${(top + bottom) / 2}) rotate(-90)`}
              textAnchor="middle"
              fontFamily={fontFamily(f, f.axisFont)}
              fontSize={fs + 2}
            >
              {shorten(f.yTitle, (bottom - top) / ((fs + 2) * 0.55))}
            </text>
          )}
        </>
      )}
    </>
  );
}

function Note({
  note,
  selected,
  height,
  onMove,
}: {
  note: Annotation;
  selected: boolean;
  height: number;
  onMove: (patch: Pick<Annotation, 'x' | 'y'>) => void;
}) {
  const { icon, size, x, y, rotation, text, color } = note;
  const group = useRef<SVGGElement>(null);
  const drag = useRef<{ dx: number; dy: number; id: number } | null>(null);
  const position = useRef({ x, y });
  function place(node: SVGGElement, a: number, b: number) {
    // Measure the rotated icon and its caption together in SVG coordinates.
    const bounds = node.getBBox();
    const scale = Math.min(1, 828 / bounds.width, (height - 12) / bounds.height);
    const px = clamp(a * 8.4, 6 - bounds.x * scale, 834 - (bounds.x + bounds.width) * scale);
    const py = clamp(
      (b * height) / 100,
      6 - bounds.y * scale,
      height - 6 - (bounds.y + bounds.height) * scale,
    );
    node.setAttribute('transform', `translate(${px} ${py}) scale(${scale})`);
    position.current = { x: px / 8.4, y: (py * 100) / height };
  }
  useLayoutEffect(() => {
    function reposition() {
      if (group.current && !drag.current) place(group.current, x, y);
    }
    reposition();
    document.fonts?.addEventListener('loadingdone', reposition);
    return () => document.fonts?.removeEventListener('loadingdone', reposition);
  });
  function locate(e: React.PointerEvent<SVGGElement>) {
    const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix);
    return { x: p.x / 8.4, y: (p.y / height) * 100 };
  }
  function move(e: React.PointerEvent<SVGGElement>) {
    if (drag.current?.id !== e.pointerId) return;
    const p = locate(e);
    place(e.currentTarget, p.x + drag.current.dx, p.y + drag.current.dy);
    if (e.type === 'pointerup') {
      drag.current = null;
      const next = position.current;
      onMove({ x: +next.x.toFixed(2), y: +next.y.toFixed(2) });
    }
  }
  return (
    <g
      ref={group}
      style={{
        cursor: 'move',
        touchAction: 'none',
        userSelect: 'none',
        ...(selected ? { outline: '1.5px dashed #537769', outlineOffset: '5px' } : {}),
      }}
      onPointerDown={(e) => {
        if (drag.current || e.button !== 0) return;
        const p = locate(e);
        drag.current = {
          dx: position.current.x - p.x,
          dy: position.current.y - p.y,
          id: e.pointerId,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerUp={move}
      onPointerCancel={(e) => {
        if (drag.current?.id !== e.pointerId) return;
        drag.current = null;
        place(e.currentTarget, x, y);
      }}
    >
      <g transform={`rotate(${rotation})`}>
        <rect width={size} height={size} x={-size / 2} y={-size / 2} fill="transparent" />
        {icon && (
          <path
            transform={`scale(${size / 24}) translate(-12 -12)`}
            d={symbols[+icon][2]}
            stroke={color}
            fill="none"
            strokeWidth="1.65"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {text && (
          <text
            y={icon ? size * 0.9 : 0}
            dy=".3em"
            textAnchor="middle"
            fill={color}
            fontSize={icon ? size * 0.34 : size}
          >
            {text}
          </text>
        )}
      </g>
    </g>
  );
}

export function ChartPlot({
  ref,
  f,
  d,
  onNote,
  selectedNote,
}: {
  selectedNote?: number;
  ref: Ref<SVGSVGElement>;
  f: Figure;
  d: PlotData;
  onNote: (i: number, patch: Pick<Annotation, 'x' | 'y'>) => void;
}) {
  const { facets, cols, offset, height } = plotLayout(f, d.names.length);
  return (
    <svg
      ref={ref}
      role="img"
      aria-label={f.heading || t('Chart preview', '图表预览')}
      className="h-auto w-full"
      width="840"
      height={height}
      viewBox={`0 0 840 ${height}`}
      fill="#24313b"
      fontFamily={fontFamily(f)}
      fontWeight={f.boldLabels ? 700 : 400}
      fontSize={f.fontSize}
    >
      {!f.transparent && <rect width="100%" height="100%" fill="white" />}
      {!!offset && (
        <text
          fontFamily={fontFamily(f, f.titleFont)}
          x="420"
          y="34"
          textAnchor="middle"
          fontSize="24"
          fontWeight="600"
        >
          {shorten(f.heading, 45)}
        </text>
      )}
      {facets ? (
        d.names.map((_, i) => (
          <g
            key={i}
            transform={`translate(${(i % cols) * 420} ${offset + (Math.floor(i / cols) * f.height) / cols}) scale(.5)`}
          >
            <Panel f={f} d={d} facet={i} />
          </g>
        ))
      ) : (
        <Panel f={f} d={d} />
      )}
      {!!f.notes.length && (
        <g fontFamily={fontFamily(f, f.noteFont)}>
          {f.notes.map((note, i) => (
            <Note
              key={i}
              selected={selectedNote === i}
              note={note}
              height={height}
              onMove={(patch) => onNote(i, patch)}
            />
          ))}
        </g>
      )}
    </svg>
  );
}
