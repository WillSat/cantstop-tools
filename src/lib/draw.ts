// Reject the partial final bucket to keep all integers equally likely.
function below(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('Invalid range');
  const limit = Math.floor(2 ** 32 / n) * n;
  const value = new Uint32Array(1);
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % n;
}

// Sparse partial Fisher–Yates shuffle. Memory scales with the draw count.
export function drawNumbers(min: number, max: number, count: number, unique: boolean) {
  const size = max - min + 1;
  if (
    !Number.isSafeInteger(min) ||
    !Number.isSafeInteger(max) ||
    size < 1 ||
    size > 2 ** 32 ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 10000 ||
    (unique && count > size)
  )
    throw new RangeError('Invalid draw');
  const swaps = new Map<number, number>();
  return Array.from({ length: count }, (_, i) => {
    if (!unique) return min + below(size);
    const j = i + below(size - i);
    const chosen = swaps.get(j) ?? j;
    swaps.set(j, swaps.get(i) ?? i);
    return min + chosen;
  });
}
export function makeGroups(names: string[], count: number) {
  if (!Number.isInteger(count) || count < 1 || count > names.length)
    throw new RangeError('Invalid group count');
  const teams = Array.from({ length: count }, () => [] as string[]);
  drawNumbers(0, names.length - 1, names.length, true).forEach((n, i) =>
    teams[i % count].push(names[n]),
  );
  return teams;
}
