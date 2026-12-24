import { describe, it, expect } from 'vitest';
import { parseChart, chartScale, linePath, palettes } from './chart';

describe('spreadsheet charts', () => {
  it('keeps blanks, quoted labels, thousands separators and negative values', () => {
    expect(parseChart('Month,A,B\r\n"May, 1","1,100",\r\nJune,0,-3.25')).toEqual({
      names: ['A', 'B'],
      labels: ['May, 1', 'June'],
      rows: [
        [1100, null],
        [0, -3.25],
      ],
    });
    expect(parseChart('Day\tA\tB\n1\t3,200\t1,000\n2\t-3\t')).toMatchObject({
      rows: [
        [3200, 1000],
        [-3, null],
      ],
    });
  });
  it.each([
    '',
    'x,y\na,foo',
    'a,b,c\na,42',
    'a,b,b\nx,1,2',
    'a,b\nb,1e999',
    'a,b\nb,1e-999',
    'a,b,c\na,,1',
  ])('rejects invalid data %s', (input) => expect(typeof parseChart(input)).toBe('string'));
  it('supports distinct colors for eight series across every palette', () => {
    for (const palette of palettes) expect(new Set(palette).size).toBe(8);
  });
  it('scales positive, negative, mixed, zero and near-identical values', () => {
    for (const row of [
      [-12, -11],
      [0, 0],
      [0.001, 0.5],
      [-1, 3],
      [1e15 - 1, 1e15],
    ]) {
      const { min, max, ticks } = chartScale([row], true);
      expect(min).toBeLessThanOrEqual(Math.min(0, ...row));
      expect(max).toBeGreaterThanOrEqual(Math.max(0, ...row));
      expect(max).toBeGreaterThan(min);
      expect(new Set(ticks).size).toBe(ticks.length);
    }
  });
  it('breaks straight, smooth and step lines at missing values', () => {
    for (const curve of [0, 1, 2])
      expect(linePath([[0, 1], [2, 3], null, [4, 5]], curve)).toBe(
        ['M0 1L2 3M4 5', 'M0 1C1 1 1 3 2 3M4 5', 'M0 1H2V3M4 5'][curve],
      );
  });
});
