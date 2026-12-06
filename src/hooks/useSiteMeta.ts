import { useCallback, useEffect } from 'react';
import {
  canonicalUrl,
  isIndexableHost,
  localizedPath,
  stripLanguagePrefix,
} from '../lib/site';
import { getLanguage } from '../lib/i18n';

export function usePageMeta(
  title: string,
  description?: string,
  options?: { noIndex?: boolean },
) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    const currentPath = window.location.pathname;
    const logicalPath = stripLanguagePrefix(currentPath);
    const language = getLanguage();
    const enUrl = canonicalUrl(localizedPath(logicalPath, 'en'));
    const zhUrl = canonicalUrl(localizedPath(logicalPath, 'zh'));
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', canonicalUrl(currentPath));
    const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonicalUrl(currentPath));

    const alternates = [
      ['hreflang-en', enUrl],
      ['hreflang-zh', zhUrl],
      ['hreflang-default', enUrl],
    ] as const;
    for (const [id, href] of alternates) {
      let link = document.getElementById(id) as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.id = id;
        link.rel = 'alternate';
        link.hreflang = id === 'hreflang-zh' ? 'zh-CN' : id === 'hreflang-en' ? 'en' : 'x-default';
        document.head.appendChild(link);
      }
      link.href = href;
    }

    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previousRobots = robots?.getAttribute('content') ?? null;
    if (robots) {
      const noIndex = options?.noIndex || !isIndexableHost(window.location.hostname);
      robots.setAttribute('content', noIndex ? 'noindex, nofollow' : 'index, follow');
    }

    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const previousDescription = meta?.getAttribute('content') ?? null;
    if (meta && description) meta.setAttribute('content', description);

    const socialMeta = [
      ['meta[property="og:title"]', title],
      ['meta[property="og:description"]', description],
      ['meta[name="twitter:title"]', title],
      ['meta[name="twitter:description"]', description],
    ] as const;
    const previousSocial = socialMeta.map(([selector]) => {
      const element = document.querySelector<HTMLMetaElement>(selector);
      return { element, content: element?.getAttribute('content') ?? null };
    });

    socialMeta.forEach(([, content], index) => {
      const element = previousSocial[index].element;
      if (element && content) element.setAttribute('content', content);
    });

    const ogLocale = document.querySelector<HTMLMetaElement>('meta[property="og:locale"]');
    const previousOgLocale = ogLocale?.getAttribute('content') ?? null;
    if (ogLocale) ogLocale.setAttribute('content', language === 'zh' ? 'zh_CN' : 'en_US');
    const ogLocaleAlternate = document.querySelector<HTMLMetaElement>(
      'meta[property="og:locale:alternate"]',
    );
    const previousOgLocaleAlternate = ogLocaleAlternate?.getAttribute('content') ?? null;
    if (ogLocaleAlternate) {
      ogLocaleAlternate.setAttribute('content', language === 'zh' ? 'en_US' : 'zh_CN');
    }

    return () => {
      document.title = previousTitle;
      if (meta && previousDescription !== null) meta.setAttribute('content', previousDescription);
      if (robots && previousRobots !== null) robots.setAttribute('content', previousRobots);
      previousSocial.forEach(({ element, content }) => {
        if (element && content !== null) element.setAttribute('content', content);
      });
      if (ogLocale && previousOgLocale !== null) ogLocale.setAttribute('content', previousOgLocale);
      if (ogLocaleAlternate && previousOgLocaleAlternate !== null) {
        ogLocaleAlternate.setAttribute('content', previousOgLocaleAlternate);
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
