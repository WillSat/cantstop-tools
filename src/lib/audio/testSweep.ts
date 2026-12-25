// Mono PCM test signal. Feed the normal file player so the sweep can be paused and scrubbed.
export function createTestSweep(): File {
  const rate = 24000;
  const duration = 12;
  const frames = rate * duration;
  const buffer = new ArrayBuffer(44 + frames * 2);
  const view = new DataView(buffer);
  const tag = (offset: number, text: string) =>
    new Uint8Array(buffer, offset, 4).set(new TextEncoder().encode(text));
  tag(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, frames * 2, true);
  let phase = 0;
  for (let i = 0; i < frames; i++) {
    const ramp = Math.min(i, frames - i) / rate;
    const hz = 100 * 40 ** (ramp / (duration / 2));
    phase += (2 * Math.PI * hz) / rate;
    view.setInt16(44 + 2 * i, Math.round(1000 * Math.sin(phase) * Math.min(1, ramp / 0.08)), true);
  }
  return new File([buffer], 'Sweep 100–4000 Hz.wav', { type: 'audio/wav' });
}
