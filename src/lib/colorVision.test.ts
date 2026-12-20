import { describe, expect, it } from 'vitest';
import {
  AXES,
  DIRECTIONS,
  DISTANCES,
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
import { makeDots, inRing } from './colorPlate';
function run(answer: (p: Plate) => Choice) {
  const history: Trial[] = [];
  for (const item of createSession()) {
    const p = selectPlate(item, history);
    history.push({ ...p, answer: answer(p) });
  }
  return history;
}
describe('color vision plates', () => {
  it('keeps all colors in sRGB with matched nominal luminance and intended color distances', () => {
    for (const axis of AXES)
      for (const d of [0, ...DISTANCES])
        for (const light of LIGHTS) {
          const rgb = linearRgb(axis, d, light);
          expect(rgb.every((v) => v > 0 && v < 1)).toBe(true);
          const [r, g, b] = rgb;
          const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
          const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
          const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
          const denom = X + 15 * Y + 3 * Z;
          expect(Y).toBeCloseTo(light, 6);
          expect(Math.hypot((4 * X) / denom - 0.1977, (9 * Y) / denom - 0.4689)).toBeCloseTo(d, 6);
          const [R, G, B] = swatch(axis, d, light).map((n) => ((n / 255 + 0.055) / 1.055) ** 2.4);
          expect(Math.abs(0.2126729 * R + 0.7151522 * G + 0.072175 * B - light)).toBeLessThan(
            0.003,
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
  it('balances directions, levels and controls even for wildly different performance', () => {
    for (const choose of [expected, () => 'none' as const, () => 'left' as const]) {
      const history = run(choose);
      expect(history).toHaveLength(49);
      for (const axis of AXES) {
        const tests = history.filter((p) => p.kind === 'standard' && p.axis === axis);
        expect(tests).toHaveLength(12);
        for (const gap of DIRECTIONS) expect(tests.filter((p) => p.gap === gap)).toHaveLength(3);
        for (let i = 0; i < 6; i++) expect(tests.filter((p) => p.level === i)).toHaveLength(2);
        expect(history.filter((p) => p.kind === 'repeat' && p.axis === axis)).toHaveLength(3);
      }
      expect(history.filter((p) => p.kind === 'blank')).toHaveLength(2);
      expect(history.filter((p) => p.kind === 'contrast')).toHaveLength(2);
    }
  });
  it('uses performance to select repeat levels and excludes repeats and controls from percentages', () => {
    const good = run(expected),
      bad = run(() => 'none');
    expect(good.filter((p) => p.kind === 'repeat').every((p) => p.level >= 4)).toBe(true);
    expect(bad.filter((p) => p.kind === 'repeat').every((p) => p.level <= 1)).toBe(true);
    expect(scoreSession(good).overall.percent).toBe(100);
    expect(scoreSession(bad).overall.percent).toBe(0);
    expect(scoreSession(bad).checks.hits).toBe(2);
    const mixed = scoreSession(
      run((p) =>
        p.kind !== 'standard' || p.axis === 'tritan' || (p.axis === 'deutan' && p.level >= 3)
          ? 'none'
          : expected(p),
      ),
    );
    expect(mixed.overall).toEqual({ hits: 18, total: 36, percent: 50 });
    expect(mixed.axes.map((a) => a.percent)).toEqual([100, 50, 0]);
    expect(scoreSession(run(() => 'right')).axes.map((a) => a.percent)).toEqual([25, 25, 25]);
  });
});
