import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { setLatexMetrics } from '../../lib/latexMetrics';

const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<void>>();

async function render(source: string): Promise<void> {
  if (cache.has(source)) return;
  const existing = pending.get(source);
  if (existing) return existing;
  const task = (async () => {
    try {
      const { renderLatexToInlineSvg } = await import('../../lib/latex');
      cache.set(source, renderLatexToInlineSvg(source));
    } catch {
      cache.set(source, null);
    } finally {
      pending.delete(source);
    }
  })();
  pending.set(source, task);
  return task;
}

export function InlineLatex({ source }: { source: string }) {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const [svg, setSvg] = useState<string | null>(() => cache.get(source) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (cache.has(source)) {
      const cached = cache.get(source) ?? null;
      setSvg(cached);
      setFailed(cached === null);
      return () => {
        cancelled = true;
      };
    }
    void render(source).then(() => {
      if (cancelled) return;
      const rendered = cache.get(source) ?? null;
      setSvg(rendered);
      setFailed(rendered === null);
    });
    return () => {
      cancelled = true;
    };
  }, [source]);

  useLayoutEffect(() => {
    const element = wrapperRef.current;
    if (!element || !svg) return;
    const fontSize = Number.parseFloat(getComputedStyle(element).fontSize) || 12.5;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    if (width > 0 && height > 0) {
      setLatexMetrics(source, fontSize, { width, height });
    }
  });

  if (!svg) {
    return (
      <code className="mx-0.5 font-mono text-[0.88em] opacity-65">
        {failed ? `$${source}$` : '…'}
      </code>
    );
  }

  return (
    <span
      ref={wrapperRef}
      className="mx-0.5 inline-block max-w-full align-middle"
      title={source}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
