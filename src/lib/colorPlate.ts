import { isDigit, LIGHTS, swatch, type Digit, type Direction, type Plate } from './colorVision';

export const SIZE = 768;
const radius = SIZE / 2;
interface Dot {
  x: number;
  y: number;
  r: number;
  light: number;
}

// Generate geometry and luminance before testing membership of the ring.
// A review can recreate the identical plate from its seed.
export function makeDots(seed: number) {
  let state = seed;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 2 ** 32;
  }
  const cells = Array.from({ length: 32 * 32 }, () => [] as Dot[]);
  const dots: Dot[] = [];
  for (let i = 0; i < 24000; i++) {
    const x = random() * SIZE,
      y = random() * SIZE;
    const r = 3.4 + random() * (i < 4000 ? 7.7 : 3.5);
    if ((x - radius) ** 2 + (y - radius) ** 2 > (radius - r - 3) ** 2) continue;
    const column = Math.floor(x / 24),
      row = Math.floor(y / 24);
    let near = false;
    for (let j = Math.max(0, row - 1); j <= Math.min(31, row + 1) && !near; j++) {
      for (let k = Math.max(0, column - 1); k <= Math.min(31, column + 1) && !near; k++) {
        near = cells[j * 32 + k].some(
          (p) => (x - p.x) ** 2 + (y - p.y) ** 2 < (p.r + r + 1.6) ** 2,
        );
      }
    }
    if (near) continue;
    const dot = { x, y, r, light: Math.floor(random() * LIGHTS.length) };
    cells[row * 32 + column].push(dot);
    dots.push(dot);
  }
  return dots;
}

export function inRing(x: number, y: number, gap: Direction) {
  const d = x * x + y * y;
  if (d < 136 ** 2 || d > 268 ** 2) return false;
  const horizontal = gap === 'left' || gap === 'right';
  const forward = gap === 'left' ? -x : gap === 'right' ? x : gap === 'up' ? -y : y;
  return forward < 0 || Math.abs(horizontal ? y : x) > 63;
}

// Rounded seven-segment numerals. Dot locations never depend on the mask.
// Each stroke is an axis-aligned line with round caps. The same data
// drives both the dot membership test and the keypad SVG.
const strokes = [
  [-107, -216, 107, -216],
  [131, -189, 131, -27],
  [131, 27, 131, 189],
  [-107, 216, 107, 216],
  [-131, 27, -131, 189],
  [-131, -189, -131, -27],
  [-107, 0, 107, 0],
  [0, -207, 0, 207],
];
export const digitStrokes = [
  'abcdef',
  'h',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
].map((parts) =>
  [...parts].map((part) => {
    const [x1, y1, x2, y2] = strokes[part.charCodeAt(0) - 97];
    return { x1, y1, x2, y2, r: part === 'h' ? 48 : 46 };
  }),
);
export function inDigit(x: number, y: number, digit: Digit) {
  return digitStrokes[Number(digit)].some(
    ({ x1, y1, x2, y2, r }) =>
      Math.max(x1 - x, 0, x - x2) ** 2 + Math.max(y1 - y, 0, y - y2) ** 2 <= r * r,
  );
}

export function drawPlate(canvas: HTMLCanvasElement, plate: Plate, reveal = false) {
  const context = canvas.getContext('2d', { colorSpace: 'srgb' });
  if (!context) throw new Error('Canvas unavailable');
  const colors = (target: boolean) =>
    LIGHTS.map((light) => {
      const control = reveal || plate.kind === 'contrast' || plate.kind === 'practice';
      const distance =
        control || plate.kind === 'blank'
          ? 0
          : ((target ? 1 : -1) * plate.polarity * plate.distance) / 2;
      const Y = control && target && plate.kind !== 'blank' ? light + 0.47 : light;
      return 'rgb(' + swatch(plate.axis, distance, Y).join(',') + ')';
    });
  const foreground = colors(true),
    background = colors(false);
  context.fillStyle = '#222425';
  context.fillRect(0, 0, SIZE, SIZE);
  for (const dot of makeDots(plate.seed)) {
    const x = dot.x - radius,
      y = dot.y - radius;
    const inside = isDigit(plate.target) ? inDigit(x, y, plate.target) : inRing(x, y, plate.target);
    context.fillStyle = (inside ? foreground : background)[dot.light];
    context.beginPath();
    context.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    context.fill();
  }
}
