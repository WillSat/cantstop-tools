import { describe, expect, it } from 'vitest';
import {
  AXES,
  DIRECTIONS,
  MIN_DISTANCE,
  MAX_DISTANCE,
  REFERENCE,
  DIGITS,
  planSession,
  isDigit,
  LIGHTS,
  createSession,
  expected,
  linearRgb,
  scoreSession,
  selectPlate,
  swatch,
  type Choice,
  type Plate,
  type Trial,
} from './colorVision';
import { makeDots, inRing, inDigit } from './colorPlate';
function run(answer: (p: Plate) => Choice) {
  const history: Trial[] = [];
  const session = createSession();
  for (;;) {
    const p = selectPlate(planSession(session, history), history);
    if (!p) break;
    history.push({ ...p, answer: answer(p), elapsed: 1000 });
  }
  return history;
}
describe('color vision plates', () => {
  it('keeps all colors in sRGB with matched nominal luminance and intended color distances', () => {
    for (const axis of AXES)
      for (const d of [
        0,
        MIN_DISTANCE / 2,
        -MIN_DISTANCE / 2,
        MAX_DISTANCE / 2,
        -MAX_DISTANCE / 2,
        0.02,
        -0.02,
      ])
        for (const light of LIGHTS) {
          const rgb = linearRgb(axis, d, light);
          expect(rgb.every((v) => v > 0 && v < 1)).toBe(true);
          const [r, g, b] = rgb;
          const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
          const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
          const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
          const denom = X + 15 * Y + 3 * Z;
          expect(Y).toBeCloseTo(light, 6);
          expect(Math.hypot((4 * X) / denom - 0.1977, (9 * Y) / denom - 0.4689)).toBeCloseTo(
            Math.abs(d),
            6,
          );
          const [R, G, B] = swatch(axis, d, light).map((n) => ((n / 255 + 0.055) / 1.055) ** 2.4);
          expect(Math.abs(0.2126729 * R + 0.7151522 * G + 0.072175 * B - light)).toBeLessThan(
            0.0035,
          );
        }
  });
  it('replays a seed without changing geometry and removes the intended sector', () => {
    const dots = makeDots(9);
    expect(dots.length).toBeGreaterThan(1400);
    expect(dots).toEqual(makeDots(9));
    expect(dots[0]).not.toEqual(makeDots(11)[0]);
    for (const gap of DIRECTIONS) {
      const probes = [
        [0, -200],
        [200, 0],
        [0, 200],
        [-200, 0],
      ];
      expect(probes.map(([x, y]) => inRing(x, y, gap))).toEqual(DIRECTIONS.map((d) => d !== gap));
      expect(inRing(0, 0, gap)).toBe(false);
      expect(inRing(300, 0, gap)).toBe(false);
    }
  });
  it('produces ten distinct masks with no repeated bars outside the numeral', () => {
    const probes = [
      [0, -216],
      [131, -108],
      [131, 108],
      [0, 216],
      [-131, 108],
      [-131, -108],
      [0, 0],
    ];
    const masks = DIGITS.map((digit) =>
      probes.map(([x, y]) => Number(inDigit(x, y, digit))).join(''),
    );
    expect(new Set(masks).size).toBe(10);
    for (const digit of DIGITS) expect(inDigit(0, 368, digit)).toBe(false);
  });
  it('balances shapes and polarities and excludes practice and controls from the score', () => {
    const good = run(expected);
    const bad = run((p) => (p.distance ? 'none' : expected(p)));
    for (const trials of [good, bad]) {
      expect(trials).toHaveLength(42);
      const result = scoreSession(trials);
      expect(result.checks.hits).toBe(4);
      expect(result.practice.hits).toBe(2);
      expect(result.overall.total).toBe(36);
      expect(result.unreliable).toBe(false);
      for (const axis of AXES) {
        const tests = trials.filter((p) => p.kind === 'standard' && p.axis === axis);
        for (const digit of [true, false])
          for (const polarity of [1, -1]) {
            expect(
              tests.filter((p) => isDigit(p.target) === digit && p.polarity === polarity),
            ).toHaveLength(3);
          }
      }
    }
    expect(scoreSession(good).overall.percent).toBe(100);
    expect(scoreSession(bad).overall.percent).toBe(0);
    expect(scoreSession(good).axes.every((a) => a.high < MIN_DISTANCE)).toBe(true);
    expect(scoreSession(bad).axes.every((a) => a.low > MAX_DISTANCE)).toBe(true);
    expect(scoreSession(good.map((p) => ({ ...p, elapsed: 300 }))).unreliable).toBe(true);
    const failChecks = scoreSession(run((p) => (p.distance ? expected(p) : 'none')));
    expect(failChecks.unreliable).toBe(true);
    expect(failChecks.overall.percent).toBe(100);
  });
  it('recovers independent simulated cutoffs and repeats near the reference', () => {
    const cutoffs = { protan: 0.003, deutan: REFERENCE.deutan, tritan: 0.04 };
    const trials = run((p) => (p.distance && p.distance < cutoffs[p.axis] ? 'none' : expected(p)));
    const result = scoreSession(trials);
    expect(result.axes[1].repeats).toBe(4);
    for (const a of result.axes) {
      expect(a.median / cutoffs[a.axis]).toBeGreaterThan(0.75);
      expect(a.median / cutoffs[a.axis]).toBeLessThan(1.25);
      expect(a.low).toBeLessThan(a.median);
      expect(a.median).toBeLessThan(a.high);
    }
    expect(result.overall.total).toBe(trials.length - 6);
  });
  it('restores identical plates when undoing, even across a repeat decision', () => {
    const session = createSession(),
      history: Trial[] = [];
    for (;;) {
      const item = selectPlate(planSession(session, history), history);
      if (!item) break;
      history.push({
        ...item,
        elapsed: 700,
        answer: item.distance >= REFERENCE[item.axis] ? expected(item) : 'none',
      });
    }
    expect(history.length).toBeGreaterThan(42);
    for (const i of [0, 20, 41, 42, history.length - 1]) {
      const before = history.slice(0, i);
      expect(history[i]).toMatchObject(selectPlate(planSession(session, before), before)!);
    }
  });
});
