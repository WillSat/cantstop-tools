import { dashes, linePath, type SeriesStyle } from '../../lib/chart';
import { density, formatTick, formatTicks, regression } from '../../lib/chartStats';
import type { Figure, PlotData } from '../../lib/chartFigure';
import { Marker } from './ChartIcons';

type Point = [number, number];
type Position = (value: number) => number;
type Bounds = { left: number; right: number; top: number; bottom: number };
type Props = { f: Figure; d: PlotData; bounds: Bounds };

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

function Series({
  f,
  d,
  bounds: { left, right, bottom },
  j,
  y,
  x,
}: { x: Position; y: Position; j: number } & Props) {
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
        const base = stacked
          ? d.rows[i]
              .slice(0, j)
              .reduce<number>((n, u) => (u !== null && (v >= 0 ? u >= 0 : u < 0) ? n + u : n), 0)
          : 0;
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
            {f.labels && (
              <text
                x={px}
                y={stacked ? (end + y(base)) / 2 + 5 : Math.min(bottom - 3, y(v + delta) - 10)}
                textAnchor="middle"
                fill={stacked ? 'white' : color}
                fontSize={f.fontSize * 0.85}
              >
                {d.valueLabels.get(v)}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

export function PlotMarks(
  props: Props & { grouped: boolean; x: Position; y: Position; indices: number[] },
) {
  if (props.grouped) return <Distribution {...props} />;
  return props.indices.map((j) => (
    <g key={j} opacity={props.d.styles[j].opacity / 100}>
      <Series {...props} j={j} />
    </g>
  ));
}
