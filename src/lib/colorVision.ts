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
export const DISTANCES = [0.052, 0.028, 0.015, 0.008, 0.005, 0.003];
export const LIGHTS = [0.16, 0.21, 0.26, 0.31, 0.36, 0.41];
export const DIRECTIONS = ['up', 'right', 'down', 'left'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export type Choice = Direction | 'none';
type Kind = 'standard' | 'repeat' | 'contrast' | 'blank';
export interface Plate {
  axis: Axis;
  level: number;
  kind: Kind;
  gap: Direction;
  seed: number;
}
export interface Trial extends Plate {
  answer: Choice;
}
export const expected = (p: Plate): Choice => (p.kind === 'blank' ? 'none' : p.gap);
export const correct = (p: Trial) => p.answer === expected(p);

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

// Each block samples all axes in random order. All participants see the
// same scored difficulty distribution regardless of how they respond.
export function createSession(): Plate[] {
  const items: Plate[] = [];
  const checks = shuffle(['blank', 'contrast', 'blank', 'contrast'] as const);
  // Balance the four gaps per axis so a fixed-direction response always
  // yields 25%, independent of its orientation.
  const gaps = new Map(
    AXES.map((axis) => [axis, shuffle([...DIRECTIONS, ...DIRECTIONS, ...DIRECTIONS])]),
  );
  const add = (axis: Axis, kind: Kind) => {
    items.push({
      axis,
      kind,
      level: 0,
      seed: Math.floor(Math.random() * 2 ** 32),
      gap: kind === 'standard' ? gaps.get(axis)!.pop()! : DIRECTIONS[Math.floor(Math.random() * 4)],
    });
  };
  for (let round = 0; round < 15; round++) {
    const block = shuffle(AXES);
    const checkIndex = [2, 5, 8, 11].includes(round) ? Math.floor(Math.random() * 3) : -1;
    block.forEach((axis, i) => {
      if (i === checkIndex) add(axis, checks.pop()!);
      add(axis, [6, 13, 14].includes(round) ? 'repeat' : 'standard');
    });
  }
  return items;
}

// Choose another level near the transition between consistent recognition
// and misses. Fit an ordered split, allowing an isolated lapse on either side.
function repeatLevel(history: Trial[]) {
  const costs = DISTANCES.map((_, level) => {
    const errors = history.filter((p) => {
      const easier = p.level < level;
      return p.level !== level && easier !== correct(p);
    }).length;
    const samples = history.filter((p) => p.level === level);
    const hits = samples.filter(correct).length;
    return errors + Math.abs(hits - samples.length / 2) + samples.length * 0.01;
  });
  const best = Math.min(...costs);
  const levels = costs.flatMap((n, i) => (n === best ? [i] : []));
  return levels[Math.floor(levels.length / 2)];
}
export function selectPlate(item: Plate, history: Trial[]): Plate {
  if (item.kind === 'blank' || item.kind === 'contrast') return item;
  const previous = history.filter(
    (p) => p.axis === item.axis && (p.kind === 'standard' || p.kind === 'repeat'),
  );
  if (item.kind === 'repeat') return { ...item, level: repeatLevel(previous) };
  const standard = previous.filter((p) => p.kind === 'standard');
  const seen = standard.slice(standard.length - (standard.length % DISTANCES.length));
  const available = DISTANCES.map((_, i) => i).filter((i) => !seen.some((p) => p.level === i));
  const last = previous.at(-1);
  const target = last ? last.level + (correct(last) ? 1 : -1) : 1;
  const level = available.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  return { ...item, level };
}

function tally(trials: Trial[]) {
  const hits = trials.filter(correct).length;
  return {
    hits,
    total: trials.length,
    percent: trials.length ? Math.round((hits / trials.length) * 100) : 0,
  };
}
export function scoreSession(history: Trial[]) {
  const standard = history.filter((p) => p.kind === 'standard');
  const checks = history.filter((p) => p.kind === 'blank' || p.kind === 'contrast');
  const axes = AXES.map((axis) => {
    const tests = standard.filter((p) => p.axis === axis);
    const repeats = history.filter((p) => p.kind === 'repeat' && p.axis === axis);
    const levels = DISTANCES.map((_, i) =>
      tally([...tests, ...repeats].filter((p) => p.level === i)),
    );
    const consistent = DISTANCES.filter(
      (_, i) => tests.filter((p) => p.level === i && correct(p)).length !== 1,
    ).length;
    return { axis, ...tally(tests), repeat: tally(repeats), levels, consistent };
  });
  return { overall: tally(standard), axes, checks: tally(checks) };
}
