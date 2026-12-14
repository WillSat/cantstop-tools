// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MAX_INPUT_LENGTH,
  calculate,
  getCalculatorEngineStatus,
  isCalculatorEngineReady,
  looksLikeEquation,
} from './calculator';

describe('calculator lazy engine loading', () => {
  it('does not start loading the symbolic engine on module import', () => {
    // The calculator route imports this module eagerly; the multi-megabyte
    // Compute Engine chunk must stay idle until a user intent warms it.
    expect(getCalculatorEngineStatus()).toBe('idle');
    expect(isCalculatorEngineReady()).toBe(false);
  });

  it('rejects empty and oversized input without loading the engine', async () => {
    expect(await calculate('   ')).toEqual({ kind: 'error', code: 'empty' });
    expect(await calculate('1'.repeat(MAX_INPUT_LENGTH + 1))).toEqual({
      kind: 'error',
      code: 'too-long',
    });
    expect(getCalculatorEngineStatus()).toBe('idle');
  });
});

describe('looksLikeEquation', () => {
  it('detects a top-level equals sign', () => {
    expect(looksLikeEquation('2+3*4')).toBe(false);
    expect(looksLikeEquation('x^2 - 5x + 6 = 0')).toBe(true);
    expect(looksLikeEquation('2x=4')).toBe(true);
    expect(looksLikeEquation('a = b')).toBe(true);
  });

  it('ignores equals signs nested inside braces, brackets or commands', () => {
    expect(looksLikeEquation(String.raw`\sum_{i=1}^{6} i`)).toBe(false);
    expect(looksLikeEquation(String.raw`\frac{a=b}{c}`)).toBe(false);
    expect(looksLikeEquation(String.raw`\sqrt{a=b}`)).toBe(false);
    expect(looksLikeEquation(String.raw`\left[x=1\right]`)).toBe(false);
    expect(looksLikeEquation(String.raw`\text{a=b}`)).toBe(false);
  });

  it('handles escaped braces and incomplete input', () => {
    expect(looksLikeEquation(String.raw`\frac{1}{2} = 0.5`)).toBe(true);
    expect(looksLikeEquation('')).toBe(false);
    expect(looksLikeEquation(String.raw`a \leq b`)).toBe(false);
  });
});
