import { describe, expect, it } from 'vitest';
import { detectPeaks, DEFAULT_SETTINGS, normalizeSettings } from './spectrum';

describe('spectrum readouts', () => {
  it('keeps wide maxima but suppresses low-prominence secondary peaks', () => {
    const data = new Float32Array(64).fill(-51);
    data[12] = -50;
    data[24] = -50.5;
    data[43] = -55;
    data[44] = -54;
    data[45] = -55;
    expect(detectPeaks(data, 48000, 4800, 10, 600, 4, -90)).toEqual([
      { bin: 12, frequency: 120, db: -50 },
    ]);
    expect(detectPeaks(data, 48000, 4800, 10, 600, 4, -40)).toEqual([]);
  });

  it('keeps both frequency bounds below Nyquist after a change in sample rate', () => {
    const settings = normalizeSettings(
      { ...DEFAULT_SETTINGS, freqMin: 20000, freqMax: 24000 },
      22050,
    );
    expect(settings.freqMax).toBe(22050);
    expect(settings.freqMin).toBe(18375);
    expect(normalizeSettings(settings)).toEqual(settings);
  });
});
