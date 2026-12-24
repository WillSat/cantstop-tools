import { chartScale } from './chart';

// Subtract a common offset before calculating moments of tightly clustered data.
function centered(values: number[]) {
  const origin = values[0];
  const offsets = values.map((v) => v - origin);
  const average = offsets.reduce((sum, v) => sum + v, 0) / values.length;
  return { mean: origin + average, deviations: offsets.map((v) => v - average) };
}

export function summarize(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  function quantile(p: number) {
    const i = (n - 1) * p;
    const k = Math.floor(i);
    return sorted[k] + (sorted[Math.ceil(i)] - sorted[k]) * (i - k);
  }
  const q1 = quantile(0.25),
    median = quantile(0.5),
    q3 = quantile(0.75);
  const fence = 1.5 * (q3 - q1);
  const inner = sorted.filter((v) => v >= q1 - fence && v <= q3 + fence);
  const { mean, deviations } = centered(values);
  const sd = n > 1 ? Math.sqrt(deviations.reduce((s, v) => s + v ** 2, 0) / (n - 1)) : 0;
  return {
    sorted,
    n,
    mean,
    sd,
    sem: sd / Math.sqrt(n),
    q1,
    median,
    q3,
    low: inner[0],
    high: inner[inner.length - 1],
  };
}

export function density(stats: ReturnType<typeof summarize>, smoothing: number) {
  const { sd, sorted, n } = stats;
  const span = sorted[n - 1] - sorted[0];
  if (!span) return [];
  const bandwidth = 1.06 * sd * n ** -0.2 * smoothing;
  const samples = Array.from({ length: 81 }, (_, i) => {
    const v = sorted[0] + (span * i) / 80;
    const weight = sorted.reduce((s, x) => s + Math.exp(-0.5 * ((x - v) / bandwidth) ** 2), 0);
    return { v, weight };
  });
  const max = Math.max(...samples.map((s) => s.weight));
  return samples.map(({ v, weight }) => ({ v, width: weight / max }));
}

export function histogram(columns: number[][], bins: number) {
  const values = columns.flat();
  let min = Math.min(...values),
    max = Math.max(...values);
  if (min === max) {
    const pad = Math.abs(min) * 0.05 || 0.5;
    min -= pad;
    max += pad;
  }
  const step = (max - min) / bins;
  const counts = columns.map((column) => {
    const row = Array<number>(bins).fill(0);
    for (const v of column) {
      const index = (v - min) / step;
      // An exact decimal boundary like 0.3/0.1 can round just below its integer.
      const nearest = Math.round(index);
      const bin =
        Math.abs(index - nearest) <= 4 * Number.EPSILON * index ? nearest : Math.floor(index);
      row[Math.min(bins - 1, bin)]++;
    }
    return row;
  });
  return { min, max, step, counts };
}

export function regression(points: [number, number][]) {
  if (points.length < 2) return null;
  const { mean: mx, deviations: dx } = centered(points.map(([x]) => x));
  const { mean: my, deviations: dy } = centered(points.map(([, y]) => y));
  let xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < points.length; i++) {
    xx += dx[i] ** 2;
    yy += dy[i] ** 2;
    xy += dx[i] * dy[i];
  }
  if (!xx) return null;
  const slope = xy / xx;
  return { slope, intercept: my - slope * mx, r2: yy ? Math.min(1, xy ** 2 / (xx * yy)) : null };
}

export function formatTick(n: number) {
  if (n === 0) return '0';
  if (Math.abs(n) >= 1e5 || Math.abs(n) < 0.001) return Number(n.toPrecision(4)).toExponential();
  return String(Number(n.toPrecision(6)));
}

export function formatTicks(values: number[]) {
  const distinct = new Set(values).size;
  const compact = values.map(formatTick);
  if (new Set(compact).size === distinct) return compact;
  for (let precision = 5; precision <= 17; precision++) {
    const labels = values.map((v) => String(Number(v.toPrecision(precision))));
    if (new Set(labels).size === distinct) return labels;
  }
  return values.map(String);
}

export function axis(
  values: number[],
  zero: boolean,
  count: number,
  log = false,
  lower = '',
  upper = '',
) {
  const transform = log ? Math.log10 : (n: number) => n;
  const raw = values.map(transform);
  const nice = chartScale([raw], zero, count);
  let min = nice.min,
    max = nice.max;
  if (log) {
    min = Math.floor(Math.min(...raw));
    max = Math.ceil(Math.max(...raw));
    if (min === max) {
      min--;
      max++;
    }
  }
  if (lower.trim()) min = transform(+lower);
  if (upper.trim()) max = transform(+upper);
  let ticks = nice.ticks;
  if (log || lower.trim() || upper.trim()) {
    const steps =
      log && Number.isInteger(max - min) ? Math.max(1, Math.min(count, max - min)) : count;
    ticks = Array.from({ length: steps + 1 }, (_, i) => {
      const value = i === steps ? max : min + (i * (max - min)) / steps;
      return log
        ? 10 **
            (max - min >= steps && Number.isInteger(min) && Number.isInteger(max)
              ? Math.round(value)
              : value)
        : value;
    });
  }
  ticks = [...new Set(ticks)];
  return {
    min,
    max,
    ticks,
    labels: formatTicks(ticks),
    ratio: (v: number) => (transform(v) - min) / (max - min),
  };
}
