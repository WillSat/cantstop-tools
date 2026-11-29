import { useCallback, useEffect } from 'react';
import { canonicalUrl, isIndexableHost } from '../lib/site';

export function usePageMeta(
  title: string,
  description?: string,
  options?: { noIndex?: boolean },
) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', canonicalUrl(window.location.pathname));
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonicalUrl(window.location.pathname));

    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previousRobots = robots?.getAttribute('content') ?? null;
    if (robots) {
      const noIndex = options?.noIndex || !isIndexableHost(window.location.hostname);
      robots.setAttribute('content', noIndex ? 'noindex, nofollow' : 'index, follow');
    }

    let meta: HTMLMetaElement | null = null;
    let previousDescription: string | null = null;
    if (description) {
      meta = document.querySelector('meta[name="description"]');
      if (meta) {
        previousDescription = meta.getAttribute('content');
        meta.setAttribute('content', description);
      }
    }
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) {
        meta.setAttribute('content', previousDescription);
      }
      if (robots && previousRobots !== null) {
        robots.setAttribute('content', previousRobots);
      }
    };
  }, [title, description, options?.noIndex]);
}

export function useWindowPaste(onFiles: (files: File[]) => void, enabled = true) {
  const handlePaste = useCallback(
    (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = Array.from(event.clipboardData?.items ?? []);
      const files: File[] = [];
      for (const item of items) {
        if (item.kind !== 'file') continue;
        const file = item.getAsFile();
        if (file && file.type.startsWith('image/')) files.push(file);
      }
      if (files.length === 0) {
        const clipboardFiles = Array.from(event.clipboardData?.files ?? []);
        for (const file of clipboardFiles) {
          if (file.type.startsWith('image/')) files.push(file);
        }
      }
      if (files.length > 0) {
        event.preventDefault();
        onFiles(files);
      }
    },
    [onFiles],
  );

  useEffect(() => {
    if (!enabled) return;
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enabled, handlePaste]);
}
