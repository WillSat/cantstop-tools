import { expect, it } from 'vitest';
import { drawNumbers, makeGroups } from './draw';
it('samples the whole range once including negative endpoints', () => {
  expect(drawNumbers(-2, 2, 5, true).sort((a, b) => a - b)).toEqual([-2, -1, 0, 1, 2]);
  expect(drawNumbers(4, 4, 3, false)).toEqual([4, 4, 4]);
  expect(() => drawNumbers(1, 2, 3, true)).toThrow();
});
it('assigns each person exactly once, balancing incomplete teams', () => {
  const names = ['A', 'B', 'C', 'D', 'E'];
  const groups = makeGroups(names, 3);
  expect(groups.map((g) => g.length)).toEqual([2, 2, 1]);
  expect(groups.flat().sort()).toEqual(names);
});
