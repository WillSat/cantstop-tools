import { expect, it } from 'vitest';
import { inspect, invisible } from './unicodeInspector';
it('identifies invisible formatting characters and spaces', () => {
  expect([...'\u200b\u200c\u200d\u202e\u00a0\ufeff\n '].every(invisible)).toBe(true);
  expect(invisible('中')).toBe(false);
});
it('keeps supplementary code points intact', () => {
  expect(inspect('😀')).toMatchObject({
    point: 'U+1F600',
    utf8: 'F0 9F 98 80',
    utf16: 'D83D DE00',
  });
});
