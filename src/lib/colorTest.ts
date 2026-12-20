export const LEVELS = 20;
export const DURATION = 60;
export function makeRound(level: number, random = Math.random) {
  const size = Math.min(7, 3 + Math.floor(level / 4));
  const target = Math.floor(random() * size * size);
  const hue = Math.floor(random() * 360);
  const light = 43 + Math.round(random() * 14);
  const offset = Math.round(19 * Math.pow(0.86, level) + 1);
  const shade = (l: number) => 'hsl(' + hue + ' 52% ' + l + '%)';
  return {
    size,
    target,
    base: shade(light),
    odd: shade(light + (random() < 0.5 ? offset : -offset)),
  };
}
