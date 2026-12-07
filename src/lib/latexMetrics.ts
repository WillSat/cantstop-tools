export interface LatexMetrics {
  width: number;
  height: number;
}

const cache = new Map<string, LatexMetrics>();
const listeners = new Set<() => void>();
let revision = 0;

function cacheKey(source: string, fontSize: number): string {
  return `${fontSize.toFixed(2)}|${source}`;
}

export function getLatexMetrics(
  source: string,
  fontSize: number,
): LatexMetrics | null {
  return cache.get(cacheKey(source, fontSize)) ?? null;
}

export function setLatexMetrics(
  source: string,
  fontSize: number,
  metrics: LatexMetrics,
): void {
  if (!Number.isFinite(metrics.width) || !Number.isFinite(metrics.height)) return;
  if (metrics.width <= 0 || metrics.height <= 0) return;
  const key = cacheKey(source, fontSize);
  const previous = cache.get(key);
  if (
    previous &&
    Math.abs(previous.width - metrics.width) < 0.5 &&
    Math.abs(previous.height - metrics.height) < 0.5
  ) {
    return;
  }
  cache.set(key, {
    width: Math.max(0.1, Math.round(metrics.width * 100) / 100),
    height: Math.max(0.1, Math.round(metrics.height * 100) / 100),
  });
  revision += 1;
  for (const listener of listeners) listener();
}

export function latexMetricsRevision(): number {
  return revision;
}

export function subscribeLatexMetrics(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
