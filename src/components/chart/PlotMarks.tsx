import { useLayoutEffect, useRef } from 'react';
import { placeLabels, type PlotBounds, type LabelAnchor } from '../../lib/chartLabels';
import { dashes, linePath, type SeriesStyle } from '../../lib/chart';
import { density, formatTick, formatTicks, regression } from '../../lib/chartStats';
import type { Figure, PlotData } from '../../lib/chartFigure';
import { Marker } from './ChartIcons';

type Point = [number, number];
type Position = (value: number) => number;

type Props = { f: Figure; d: PlotData; bounds: PlotBounds };

function ErrorBar({
  x,
  low,
  high,
  color,
  cap,
}: {
  x: number;
  low: number;
  high: number;
  color: string;
  cap: number;
}) {
  return (
    <path
      stroke={color}
      strokeWidth={1.8}
      d={`M${x} ${low}V${high}M${x - cap} ${low}h${2 * cap}M${x - cap} ${high}h${2 * cap}`}
    />
  );
}

function Distribution({ f, d, bounds: { left, right }, y }: { y: Position } & Props) {
  const band = (right - left) / d.names.length;
  const center = (j: number) => left + band * (j + 0.5);
  const w = Math.min(70, (band * f.bars) / 200);
  const paired = f.type === 'paired';
  return (
    <>
      {paired &&
        d.rows.map((row, i) => (
          <path
            key={i}
            d={linePath(
              row.map((v, j) => (v === null ? null : [center(j), y(v)])),
              0,
            )}
            stroke="#78818d"
            strokeWidth={1.6}
            strokeOpacity={0.48}
            fill="none"
          />
        ))}
      {d.stats.map((s, j) => {
        const x = center(j),
          style = d.styles[j],
          color = style.color;
        const box = f.type === 'box',
          violin = f.type === 'violin',
          mean = f.type === 'mean';
        const points = d.rows.map((r, i) => {
          const v = r[j];
          if (v === null) return null;
          const outlier = box && (v < s.low || v > s.high);
          if (!f.raw && !outlier && (box || violin || mean)) return null;
          const offset = paired ? 0 : ((((i + 1) * 0.618034) % 1) - 0.5) * w * 1.56;
          return (
            <g key={i} opacity={outlier || paired ? 1 : 0.72}>
              <title>{d.labels[i] + ' · ' + d.names[j] + ' · ' + v}</title>
              <Marker x={x + offset} y={y(v)} style={style} required />
            </g>
          );
        });
        const shape = violin ? density(s, f.smoothing) : [];
        const outline = [
          ...shape.map((p) => [x + w * p.width, y(p.v)]),
          ...shape.reverse().map((p) => [x - w * p.width, y(p.v)]),
        ];
        return (
          <g key={j} opacity={style.opacity / 100}>
            <title>
              {d.names[j] +
                ` · n=${s.n} · Q1=${formatTick(s.q1)} · Q2=${formatTick(s.median)} · Q3=${formatTick(s.q3)} · μ=${formatTick(s.mean)}`}
            </title>
            {box && (
              <>
                <ErrorBar x={x} low={y(s.low)} high={y(s.high)} color={color} cap={w * 0.4} />
                <rect x={x - w} y={y(s.q3)} width={w * 2} height={y(s.q1) - y(s.q3)} fill="white" />
                <rect
                  x={x - w}
                  y={y(s.q3)}
                  width={w * 2}
                  height={y(s.q1) - y(s.q3)}
                  fill={color}
                  fillOpacity={f.fill / 100}
                  stroke={color}
                  strokeWidth="2"
                />
              </>
            )}
            {outline.length > 0 && (
              <polygon
                points={outline.join(' ')}
                fill={color}
                fillOpacity={f.fill / 100}
                stroke={color}
                strokeWidth={2}
              />
            )}
            {points}
            {violin && <path d={`M${x} ${y(s.q1)}V${y(s.q3)}`} stroke={color} strokeWidth="6" />}
            {(box || violin) && (
              <path
                d={`M${x - w * (box ? 1 : 0.32)} ${y(s.median)}h${2 * w * (box ? 1 : 0.32)}`}
                stroke="#172736"
                strokeWidth="3"
              />
            )}
            {mean && (
              <>
                <title>
                  {formatTick(s.mean) +
                    ' ± ' +
                    formatTick(d.spread[j]) +
                    (f.error ? ' SEM' : ' SD')}
                </title>
                <ErrorBar
                  x={x}
                  low={y(s.mean - d.spread[j])}
                  high={y(s.mean + d.spread[j])}
                  color="#172736"
                  cap={Math.min(12, w)}
                />
                <circle cx={x} cy={y(s.mean)} r={7} fill="#172736" stroke="white" strokeWidth="2" />
              </>
            )}
          </g>
        );
      })}
    </>
  );
}

function Stroke({ path, style }: { path: string; style: SeriesStyle }) {
  return (
    <path
      d={path}
      fill="none"
      stroke={style.color}
      strokeDasharray={dashes[style.dash] || undefined}
      strokeWidth={style.width}
      strokeLinejoin="round"
    />
  );
}

type PanelProps = Props & { x: Position; y: Position; indices: number[] };
function layoutSeries({ f, d, x, y, bounds: { left, right } }: PanelProps, j: number) {
  const stacked = f.type === 'stacked',
    bar = f.type === 'bar' || stacked,
    stem = f.type === 'lollipop';
  const band = (right - left) / d.rows.length;
  const width = Math.min(95, (band * f.bars) / 100 / (stacked ? 1 : d.names.length));
  const points = d.rows.map((r, i): Point | null =>
    r[j] === null
      ? null
      : [x(i) + ((bar && !stacked) || stem ? (j - (d.names.length - 1) / 2) * width : 0), y(r[j])],
  );
  const line = f.type === 'line' || f.type === 'area';

  const bases = d.rows.map((row) =>
    stacked
      ? row
          .slice(0, j)
          .reduce<number>(
            (sum, v) => (v !== null && (row[j]! >= 0 ? v >= 0 : v < 0) ? sum + v : sum),
            0,
          )
      : 0,
  );
  return { points, width, line, stacked, bar, stem, bases };
}
type Geometry = ReturnType<typeof layoutSeries>;
function Series({
  f,
  d,
  bounds: { left, right },
  j,
  y,
  x,
  geometry,
}: PanelProps & { j: number; geometry: Geometry }) {
  const style = d.styles[j],
    color = style.color;
  const numericX = (v: number) => left + d.xAxis!.ratio(v) * (right - left);
  if (f.type === 'ecdf') {
    const { n, sorted } = d.stats[j];
    const path =
      'M' +
      left +
      ' ' +
      y(0) +
      sorted.map((v, i) => 'H' + numericX(v) + 'V' + y((i + 1) / n)).join('') +
      'H' +
      right;
    return <Stroke path={path} style={style} />;
  }
  if (f.type === 'hist') {
    const width = ((right - left) * d.hist.step) / (d.xAxis!.max - d.xAxis!.min);
    const edges = formatTicks(
      Array.from({ length: f.bins + 1 }, (_, i) =>
        i === f.bins ? d.hist.max : d.hist.min + i * d.hist.step,
      ),
    );
    return d.hist.counts[j].map((count, i) => {
      return (
        <rect
          key={i}
          x={numericX(d.hist.min) + width * i}
          y={y(count)}
          width={width}
          height={y(0) - y(count)}
          stroke={color}
          fill={color}
          fillOpacity={f.fill / 100}
        >
          <title>
            {d.names[j] +
              ' · ' +
              '[' +
              edges[i] +
              ', ' +
              edges[i + 1] +
              (i === f.bins - 1 ? ']' : ')') +
              ' · ' +
              count}
          </title>
        </rect>
      );
    });
  }
  const { points, width, line, stacked, bar, stem, bases } = geometry;
  const segments: Point[][] = [];
  if (f.type === 'area' || d.errorMode === 2) {
    points.forEach((p, i) => {
      if (!p) return;
      if (!points[i - 1]) segments.push([]);
      segments[segments.length - 1].push([p[0], i]);
    });
  }
  const fit =
    f.type === 'scatter' && f.trend && d.xAxis && !f.logY && f.xMode !== 3
      ? regression(d.rows.flatMap((r, i): Point[] => (r[j] === null ? [] : [[d.numeric[i], r[j]]])))
      : null;
  const visibleX = d.numeric.filter((_, i) => points[i]);
  return (
    <>
      {segments.map((segment, k) => {
        const upper: Point[] = segment.map(([px, i]) => [px, y(d.rows[i][j]! + d.errors[i][j])]);
        const lower: Point[] = segment
          .map(([px, i]): Point => [px, y(f.type === 'area' ? 0 : d.rows[i][j]! - d.errors[i][j])])
          .reverse();
        const back =
          style.curve === 2
            ? lower.map(([px, py], i) => (i ? 'V' + py + 'H' + px : 'L' + px + ' ' + py)).join('')
            : linePath(lower, style.curve).replace('M', 'L');
        return (
          <path
            key={k}
            d={linePath(upper, style.curve) + back + 'Z'}
            fill={color}
            opacity={f.fill / 100}
          />
        );
      })}
      {line && <Stroke path={linePath(points, style.curve)} style={style} />}
      {fit && (
        <Stroke
          path={linePath(
            [Math.min(...visibleX), Math.max(...visibleX)].map((v) => [
              x(d.numeric.indexOf(v)),
              y(fit.slope * v + fit.intercept),
            ]),
            0,
          )}
          style={style}
        />
      )}
      {points.map((p, i) => {
        if (!p) return null;
        const [px, py] = p,
          v = d.rows[i][j]!;
        const base = bases[i];
        const end = stacked ? y(base + v) : py;
        const delta = d.errors[i][j];
        const alone = !points[i - 1] && !points[i + 1];
        return (
          <g key={i}>
            <title>
              {d.labels[i] + ' · ' + d.names[j] + ' · ' + v + (d.errorMode ? ' ± ' + delta : '')}
            </title>
            {bar && (
              <rect
                x={px - width * 0.46}
                y={Math.min(y(base), end)}
                width={width * 0.92}
                height={Math.abs(y(base) - end)}
                fill={color}
              />
            )}
            {stem && <path d={`M${px} ${y(0)}V${py}`} stroke={color} strokeWidth={style.width} />}
            {(d.errorMode === 1 || (alone && d.errorMode === 2)) && delta > 0 && (
              <ErrorBar
                x={px}
                low={y(v - delta)}
                high={y(v + delta)}
                color={bar ? '#253543' : color}
                cap={bar ? Math.min(width * 0.38, 7) : 6}
              />
            )}
            {!bar && (!line || alone || i % Math.ceil(points.length / 60) === 0) && (
              <Marker x={px} y={py} style={style} required={!line || alone} />
            )}
            {!bar && <circle cx={px} cy={py} r="7" fill="transparent" />}
          </g>
        );
      })}
    </>
  );
}

function ValueLabels({
  f,
  d,
  bounds,
  indices,
  y,
  geometries,
}: PanelProps & { geometries: Geometry[] }) {
  const group = useRef<SVGGElement>(null);
  const items: { anchor: LabelAnchor; label: string; color: string; key: string }[] = [];
  const xs = geometries.flatMap((g) => g.points.flatMap((p) => (p ? [p[0]] : [])));
  const minX = Math.min(...xs),
    maxX = Math.max(...xs);
  const labelSize = f.fontSize * 0.85;
  const constrained = geometries[0].bar || geometries[0].stem;
  const fontSize = constrained
    ? Math.min(
        labelSize,
        Math.max(
          10,
          (geometries[0].width * 0.92 - 5) /
            (Math.max(...Array.from(d.valueLabels.values(), (s) => s.length)) * 0.67),
        ),
      )
    : labelSize;
  // Visit the first and last rows before the interior, sharing space across series.
  const order = d.rows.map((_, i) => i);
  if (order.length > 2) order.splice(1, 0, order.pop()!);
  for (const i of order)
    indices.forEach((j, k) => {
      const { points, line, width, bases, bar, stacked, stem } = geometries[k];
      const p = points[i];
      if (!p) return;
      const [px, py] = p;
      const value = d.rows[i][j]!,
        delta = d.errors[i][j],
        style = d.styles[j];
      const base = y(bases[i]),
        end = stacked ? y(bases[i] + value) : py;
      const half = stem ? style.width / 2 : width * 0.46;
      const prev = line && points[i - 1];
      const anchor: LabelAnchor = {
        x: px,
        y: py,
        edge: constrained ? undefined : px === minX ? -1 : px === maxX ? 1 : undefined,
        high: y(value + delta),
        low: y(value - delta),
        radius: bar ? (delta ? 7 : 1) : Math.max(delta ? 7 : 0, style.size * 1.4),
        bar:
          bar || stem
            ? {
                left: px - half,
                right: px + half,
                top: Math.min(base, end),
                bottom: Math.max(base, end),
              }
            : undefined,
        inside: stacked,
        negative: value < 0,
        previous: prev ? { x: prev[0], y: prev[1] } : undefined,
      };
      items.push({
        anchor,
        label: d.valueLabels.get(value)!,
        color: stacked ? 'white' : style.color,
        key: i + '-' + j,
      });
    });
  useLayoutEffect(() => {
    const nodes = Array.from(group.current!.querySelectorAll('text'));
    const arrange = () => {
      const sizes = nodes.map((node) => node.getBBox());
      const reserved: PlotBounds[] = [];
      if (f.reference.trim() && f.referenceLabel) {
        const ry = y(+f.reference);
        reserved.push({
          left: bounds.right - f.fontSize * f.referenceLabel.length - 10,
          right: bounds.right,
          top: ry - f.fontSize - 9,
          bottom: ry,
        });
      }
      const positions = placeLabels(
        {
          ...bounds,
          left: bounds.left + 2,
          right: bounds.right - 2,
          top: bounds.top - (f.frame === 2 ? 0 : 20),
          bottom: bounds.bottom - 2,
        },
        items.map((item) => item.anchor),
        sizes,
        reserved,
      );
      nodes.forEach((node, i) => {
        const p = positions[i];
        if (!p) {
          node.setAttribute('visibility', 'hidden');
          return;
        }
        node.removeAttribute('visibility');
        const b = sizes[i];
        node.setAttribute(
          'transform',
          `translate(${p.x - b.x - b.width / 2} ${p.y - b.y - b.height / 2})`,
        );
      });
    };
    arrange();
    document.fonts?.addEventListener('loadingdone', arrange);
    return () => document.fonts?.removeEventListener('loadingdone', arrange);
  });
  return (
    <g
      ref={group}
      data-value-labels=""
      fontSize={fontSize}
      pointerEvents="none"
      paintOrder="stroke"
      stroke={f.type === 'stacked' ? 'none' : 'white'}
      strokeWidth={3}
      strokeLinejoin="round"
    >
      {items.map(({ key, color, label }) => (
        <text key={key} fill={color}>
          {label}
        </text>
      ))}
    </g>
  );
}

export function PlotMarks(props: PanelProps & { grouped: boolean }) {
  if (props.grouped) return <Distribution {...props} />;
  const geometries = props.indices.map((j) => layoutSeries(props, j));
  return (
    <>
      {props.indices.map((j, k) => (
        <g key={j} opacity={props.d.styles[j].opacity / 100}>
          <Series {...props} j={j} geometry={geometries[k]} />
        </g>
      ))}
      {props.f.labels && !['hist', 'ecdf'].includes(props.f.type) && (
        <ValueLabels {...props} geometries={geometries} />
      )}
    </>
  );
}
