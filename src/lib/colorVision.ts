// The three co-punctal points are in CIE 1976 u′v′, not CIE xy.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC5316232/
// These distances and the trial protocol are site-specific, not clinical norms.
export const AXES = ['protan', 'deutan', 'tritan'] as const;
export type Axis = (typeof AXES)[number];
const points: Record<Axis, readonly [number, number]> = {
  protan: [0.658, 0.501],
  deutan: [-1.217, 0.783],
  tritan: [0.257, 0],
};
// Provisional scale anchors inspired by the public AREALME test. They do
// not affect within-block distances or the prior, and are not population norms.
export const REFERENCE = { protan: 0.0062, deutan: 0.0062, tritan: 0.0105 };
export const LIGHTS = Array.from({ length: 64 }, (_, i) => 0.16 + (0.25 * i) / 63);
export const DIRECTIONS = ['up', 'right', 'down', 'left'] as const;
export const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export type Digit = (typeof DIGITS)[number];
export type Choice = Direction | Digit | 'none';
export interface Plate {
  axis: Axis;
  kind: 'practice' | 'standard' | 'repeat' | 'contrast' | 'blank';
  target: Direction | Digit;
  distance: number;
  polarity: number;
  seed: number;
}
export interface Trial extends Plate {
  answer: Choice;
  elapsed: number;
}
export const isDigit = (value: string): value is Digit => /^[0-9]$/.test(value);
export const expected = (p: Plate): Choice => (p.kind === 'blank' ? 'none' : p.target);
export const correct = (p: Trial) => p.answer === expected(p);
const scored = (p: Plate) => p.kind === 'standard' || p.kind === 'repeat';

export function linearRgb(axis: Axis, distance: number, Y: number) {
  const [a, b] = points[axis];
  const du = a - 0.1977,
    dv = b - 0.4689;
  const k = distance / Math.hypot(du, dv);
  const u = 0.1977 + k * du,
    v = 0.4689 + k * dv;
  const X = (9 * u * Y) / (4 * v),
    Z = ((12 - 3 * u - 20 * v) * Y) / (4 * v);
  // Inverse sRGB matrix, D65. The entire stimulus set is in gamut.
  return [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ];
}
export function swatch(axis: Axis, distance: number, Y: number) {
  return linearRgb(axis, distance, Y).map((v) =>
    Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)),
  );
}

function shuffle<T>(items: readonly T[]) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const BASE = 12;
const EXTRA = 4;
export const MAIN_COUNT = BASE * 3 + 4;

export function createSession() {
  const items: Plate[] = [];
  const add = (axis: Axis, kind: Plate['kind'], digit: boolean, polarity: number) => {
    const options = digit ? DIGITS : DIRECTIONS;
    items.push({
      axis,
      kind,
      target: options[Math.floor(Math.random() * options.length)],
      seed: Math.floor(Math.random() * 2 ** 32),
      distance: 0,
      polarity,
    });
  };
  add('protan', 'practice', false, 1);
  add('deutan', 'practice', true, 1);
  const checks = shuffle(['contrast', 'contrast', 'blank', 'blank'] as const);
  for (let block = 0; block < (BASE + EXTRA) / 4; block++) {
    // Within each axis, show both polarities for both shapes in random order.
    const sequences = new Map(AXES.map((axis) => [axis, shuffle([0, 1, 2, 3])]));
    for (let i = 0; i < 4; i++) {
      const round = block * 4 + i;
      const checkIndex = [1, 4, 7, 10].includes(round) ? Math.floor(Math.random() * 3) : -1;
      shuffle(AXES).forEach((axis, index) => {
        if (index === checkIndex) add(axis, checks.pop()!, round < 6, 1);
        const n = sequences.get(axis)![i];
        add(axis, round < BASE ? 'standard' : 'repeat', n >= 2, n % 2 === 0 ? 1 : -1);
      });
    }
  }
  return items;
}

// Log-uniform prior extending past the displayable range. A fixed-slope
// Weibull model avoids estimating an extra parameter from a short run.
export const MIN_DISTANCE = 0.0018;
export const MAX_DISTANCE = 0.08;
function logGrid(low: number, high: number, count: number) {
  return Array.from({ length: count }, (_, i) => low * (high / low) ** (i / (count - 1)));
}
const thresholds = logGrid(0.0009, 0.16, 161);
const candidates = logGrid(MIN_DISTANCE, MAX_DISTANCE, 41);
function probability(distance: number, threshold: number, digit: boolean) {
  const guess = digit ? 0.1 : 0.25;
  return 0.94 - (0.94 - guess) * Math.exp(-((distance / threshold) ** 2.5));
}
function posterior(tests: Trial[]) {
  const weights = thresholds.map((threshold) =>
    tests.reduce((weight, p) => {
      const hit = probability(p.distance, threshold, isDigit(p.target));
      return weight * (correct(p) ? hit : 1 - hit);
    }, 1),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}
function entropy(p: number) {
  return -p * Math.log(p) - (1 - p) * Math.log(1 - p);
}
// Expected information gain = entropy of the predicted answer minus
// the posterior average of its conditional entropy (Kontsevich & Tyler).
function bestDistance(weights: number[], digit: boolean) {
  let best = -Infinity;
  let distance = candidates[0];
  for (const d of candidates) {
    let mean = 0,
      noise = 0;
    thresholds.forEach((threshold, i) => {
      const hit = probability(d, threshold, digit);
      mean += weights[i] * hit;
      noise += weights[i] * entropy(hit);
    });
    const gain = entropy(mean) - noise;
    if (gain > best) {
      best = gain;
      distance = d;
    }
  }
  return distance;
}
function estimate(tests: Trial[]) {
  const weights = posterior(tests);
  function quantile(q: number) {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += weights[i];
      if (sum >= q) return thresholds[i];
    }
    return thresholds[thresholds.length - 1];
  }
  return { low: quantile(0.1), median: quantile(0.5), high: quantile(0.9) };
}

export function selectPlate(plan: Plate[], history: Trial[]): Plate | undefined {
  const item = plan[history.length];
  if (!item || !scored(item)) return item;
  const tests = history.filter((p) => p.axis === item.axis && scored(p));
  const distance = tests.length ? bestDistance(posterior(tests), isDigit(item.target)) : 0.045;
  return { ...item, distance };
}

// Decide the whole repeat block at once, so progress stays stable and an
// undo across the boundary can recompute the plan from the revised answers.
export function planSession(session: Plate[], history: Trial[]) {
  const main = session.filter((p) => p.kind !== 'repeat');
  if (history.length < main.length) return main;
  const repeat = AXES.filter((axis) => {
    const { low, high } = estimate(history.filter((p) => p.axis === axis && p.kind === 'standard'));
    return high / low > 2 || (low <= REFERENCE[axis] && high >= REFERENCE[axis]);
  });
  return session.filter((p) => p.kind !== 'repeat' || repeat.includes(p.axis));
}

function tally(trials: Trial[]) {
  const hits = trials.filter(correct).length;
  return {
    hits,
    total: trials.length,
    percent: trials.length ? Math.round((100 * hits) / trials.length) : 0,
  };
}
export function scoreSession(history: Trial[]) {
  const tests = history.filter(scored);
  const checks = history.filter((p) => p.kind === 'contrast' || p.kind === 'blank');
  const practice = history.filter((p) => p.kind === 'practice');
  const rushed = tests.filter((p) => p.elapsed < 350).length;
  const axes = AXES.map((axis) => {
    const samples = tests.filter((p) => p.axis === axis);
    const { low, median, high } = estimate(samples);
    return { axis, ...tally(samples), low, median, high, repeats: samples.length - BASE };
  });
  return {
    overall: tally(tests),
    axes,
    checks: tally(checks),
    practice: tally(practice),
    rushed,
    unreliable:
      checks.some((p) => !correct(p)) ||
      practice.some((p) => !correct(p)) ||
      rushed >= Math.ceil(tests.length / 4),
  };
}
