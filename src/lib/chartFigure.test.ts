import { describe, expect, it } from 'vitest';
import { chartNames, type ChartType } from './chart';
import { changeKind } from './chartGuide';
import {
  changeInput,
  changePairing,
  defaults,
  examples,
  prepareFigure,
  sample,
  type Figure,
} from './chartFigure';
import { density, histogram, regression, summarize } from './chartStats';
import { openProject, saveProject } from './chartProject';

function plot(patch: Partial<Figure>) {
  const result = prepareFigure({ ...defaults, ...patch });
  if (typeof result === 'string') throw Error(result);
  return result;
}
describe('scientific figures', () => {
  it('renders every preset and every chart on the initial table', () => {
    for (const type of Object.keys(chartNames) as ChartType[])
      expect(plot({ ...sample(0), type }).series.length).toBeGreaterThan(0);
    examples().forEach((_, i) => expect(plot(sample(i)).styles.length).toBeGreaterThan(0));
  });
  it('keeps the correct X spacing, explicit domains and logarithmic distances', () => {
    const input = 'X,A\n1,1\n10,10\n100,100';
    const linear = plot({ input, xLower: '0', xUpper: '200' });
    expect(linear.xAxis!.ratio(10)).toBeCloseTo(0.05);
    const log = plot({ input, xMode: 3, logY: true });
    expect(log.xAxis!.ratio(10)).toBe(0.5);
    expect(log.yAxis.ratio(10)).toBe(0.5);
    expect(plot({ input, xMode: 1 }).xAxis).toBeNull();
  });
  it('separates paired errors, preserves gaps and includes the whole interval', () => {
    const p = plot({ input: 'X,A,dA,B,dB\n1,2,4,5,2\n2,,,3,1', pairedError: 2 });
    expect(p.names).toEqual(['A', 'B']);
    expect(p.rows).toEqual([
      [2, 5],
      [null, 3],
    ]);
    expect(p.errors).toEqual([
      [4, 2],
      [0, 1],
    ]);
    expect(p.yAxis.min).toBeLessThanOrEqual(-2);
    expect(p.yAxis.max).toBeGreaterThanOrEqual(7);
  });
  it.each([
    { input: 'X,Y\n1,1', pairedError: 1 },
    { input: 'X,Y,E\n1,2,-1', pairedError: 1 },
    { input: 'X,Y,E\n1,2,3\n2,4,', pairedError: 2 },
    { input: 'X,Y,E\n1,2,3', pairedError: 2, logY: true },
    { input: 'X,A\n1,1\n2,0', logY: true },
    { input: 'X,A\n1,1\n2,0', lower: '1' },
    { input: 'X,A\n1,1\n2,0', xUpper: '1' },
    { input: 'X,A\n1,1', reference: 'Infinity' },
    { input: 'X,A\n1,1', type: 'mean' as const },
  ])('rejects invalid intervals or domains %o', (patch) => {
    expect(typeof prepareFigure({ ...defaults, ...patch })).toBe('string');
  });
  it('computes positive and negative stacked extents independently', () => {
    const p = plot({ input: 'X,A,B,C,D\nx,7,-5,9,-8', type: 'stacked' });
    expect(p.yAxis.max).toBeGreaterThanOrEqual(16);
    expect(p.yAxis.min).toBeLessThanOrEqual(-13);
  });
  it('uses interpolated quartiles, Tukey whiskers, sample SD and a bounded density', () => {
    const stats = summarize([4, 1, 100, 2, 3]);
    expect(stats).toMatchObject({ q1: 2, median: 3, q3: 4, low: 1, high: 4 });
    expect(summarize([1, 2, 3]).sd).toBe(1);
    expect(summarize([1, 2, 3]).sem).toBeCloseTo(1 / Math.sqrt(3));
    expect(Math.max(...density(stats, 1).map((p) => p.width))).toBeCloseTo(1);
    expect(density(summarize([3, 3]), 1)).toEqual([]);
  });
  it('counts a rightmost bin endpoint once and handles constant observations', () => {
    expect(
      histogram(
        [
          [0, 1, 2, 3, 4],
          [0, 3],
        ],
        2,
      ).counts,
    ).toEqual([
      [2, 3],
      [1, 1],
    ]);
    expect(histogram([[1, 1]], 5).counts[0].reduce((a, b) => a + b)).toBe(2);
  });
  it('fits a line and reports undefined fits and R²', () => {
    expect(
      regression([
        [1, 4],
        [2, 6],
        [3, 8],
      ]),
    ).toEqual({ slope: 2, intercept: 2, r2: 1 });
    expect(
      regression([
        [0, 2],
        [0, 1],
      ]),
    ).toBeNull();
    expect(
      regression([
        [0, 2],
        [1, 2],
      ])?.r2,
    ).toBeNull();
  });
  it('round trips projects without accepting unsafe styles or unreasonable sizes', () => {
    const f = {
      ...sample(2),
      edits: { series0: { marker: 12, color: '#3974ac' } },
      notes: [{ icon: '0', text: 'hi', x: 12.9, y: 10, color: '#243b3a', size: 25, rotation: -45 }],
    };
    expect(openProject(saveProject(f))).toEqual(f);
    expect(openProject(saveProject({ ...f, bins: 1e8 }))).toBeNull();
    expect(
      openProject(saveProject({ ...f, edits: { series0: { color: 'url(http://invalid)' } } })),
    ).toBeNull();
    expect(openProject(saveProject({ ...f, notes: [{ ...f.notes[0], icon: '99' }] }))).toBeNull();
    expect(openProject('{}')).toBeNull();
  });
});

describe('studio editing and numerical edge cases', () => {
  it('matches named data on reorder, deletion and rename', () => {
    const original: Figure = {
      ...defaults,
      type: 'pie',
      input: 'X,A,B,C\nx,1,2,3\ny,4,5,6',
      column: 1,
      edits: { series1: { dash: 2 }, slice0: { color: '#fadbcd' } },
    };
    const moved = { ...original, ...changeInput(original, 'X,B,A\ny,5,4\nx,2,1') };
    expect(moved.column).toBe(0);
    expect(moved.edits).toEqual({ series0: { dash: 2 }, slice1: { color: '#fadbcd' } });
    expect(plot(moved).slices).toEqual([5, 2]);
    const renamed = { ...moved, ...changeInput(moved, 'X,Z,A\ny,5,4\nx,2,1') };
    expect(renamed.edits).toEqual(moved.edits);
    expect(changeInput(renamed, 'X,A\ny,4\nx,1').edits).toEqual({ slice1: { color: '#fadbcd' } });
  });
  it('keeps errors out of distributions and maps the selected value when pairing changes', () => {
    const line = { ...sample(2), column: 1, edits: { series1: { marker: 0 } } };
    const violin = { ...line, ...changeKind(line, 'violin') };
    expect(plot(violin).columns).toEqual(plot(line).columns);
    expect(plot(violin).errorMode).toBe(0);
    expect(plot(violin).styles[1].marker).toBe(1);
    const back = { ...violin, ...changeKind(violin, 'line') };
    expect(plot(back).errorMode).toBe(2);
    expect(plot(back).styles[1].marker).toBe(0);
    const all = { ...line, ...changePairing(line, 0) };
    expect(all.column).toBe(2);
    expect(all.edits).toEqual({ series2: { marker: 0 } });
    expect(changePairing(all, 2).column).toBe(1);
  });
  it('restores compatible axes after project import and accepts projects without axis recall', () => {
    const line = {
      ...sample(0),
      lower: '40',
      upper: '100',
      xUpper: '82',
      reference: '75',
      referenceLabel: 'Goal',
      logY: true,
    };
    const histogram = { ...line, ...changeKind(line, 'hist') };
    expect(histogram).toMatchObject({
      lower: '',
      upper: '',
      xUpper: '',
      reference: '',
      logY: false,
    });
    const restored = openProject(saveProject(histogram))!;
    expect({ ...restored, ...changeKind(restored, 'scatter') }).toMatchObject({
      lower: '40',
      upper: '100',
      xUpper: '82',
      reference: '75',
      referenceLabel: 'Goal',
      logY: true,
      xTitle: line.xTitle,
    });
    const legacy = JSON.parse(saveProject(line));
    delete legacy.figure.axesByKind;
    expect(openProject(JSON.stringify(legacy))).toEqual(line);
    legacy.figure.axesByKind = { line: { ...histogram.axesByKind.line, type: 'invalid' } };
    expect(openProject(JSON.stringify(legacy))).toBeNull();
  });
  it('separates large close ticks and still anchors bars at zero', () => {
    for (const offset of [1e6, 1e15 - 8, -1e15]) {
      const input = 'X,Y\n1,' + (offset + 1) + '\n2,' + (offset + 4);
      for (const bounds of [{}, { lower: String(offset + 1), upper: String(offset + 4) }]) {
        const { yAxis } = plot({ input, ...bounds });
        expect(yAxis.max - yAxis.min).toBeLessThan(10);
        expect(new Set(yAxis.labels).size).toBe(yAxis.ticks.length);
        expect(yAxis.ratio(offset + 1)).toBeGreaterThanOrEqual(0);
        expect(yAxis.ratio(offset + 4)).toBeLessThanOrEqual(1);
      }
      expect(plot({ input, type: 'bar' }).yAxis.min).toBeLessThanOrEqual(0);
    }
  });
  it('treats decimal endpoints consistently and avoids spurious variance and fits', () => {
    expect(histogram([[0, 0.29999, 0.3, 0.6, 1]], 10).counts[0]).toEqual([
      1, 0, 1, 1, 0, 0, 1, 0, 0, 1,
    ]);
    expect(summarize([0.1, 0.1, 0.1]).sd).toBe(0);
    expect(
      regression([
        [0.1, 1],
        [0.1, 2],
        [0.1, 3],
      ]),
    ).toBeNull();
    expect(
      regression([
        [1, 0.1],
        [2, 0.1],
        [3, 0.1],
      ])?.r2,
    ).toBeNull();
  });
});

describe('plot typography', () => {
  it('loads original typeface IDs and restores per-element settings', () => {
    const figure = {
      ...sample(0),
      font: 7,
      chineseFont: 2,
      customFont: 'Source Han Serif SC',
      titleFont: 6,
      axisFont: 4,
      noteFont: 11,
      boldLabels: true,
    };
    expect(openProject(saveProject(figure))).toEqual(figure);
    const old = JSON.parse(saveProject({ ...sample(0), font: 2 }));
    for (const key of [
      'chineseFont',
      'customFont',
      'titleFont',
      'axisFont',
      'noteFont',
      'boldLabels',
    ])
      delete old.figure[key];
    expect(openProject(JSON.stringify(old))).toEqual({ ...sample(0), font: 2 });
    for (const invalid of [
      { font: 99 },
      { noteFont: -2 },
      { customFont: 'url(remote)' + ';' },
      { chineseFont: 1.2 },
      { boldLabels: 3 },
    ]) {
      expect(openProject(saveProject({ ...figure, ...invalid } as Figure))).toBeNull();
    }
  });
});
