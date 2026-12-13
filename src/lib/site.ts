export const SITE_ORIGIN = 'https://cantstop.win';
export const INDEXABLE_HOST = 'cantstop.win';
export const SITE_NAME = 'Cantstop Tools';
export type SiteLanguage = 'en' | 'zh';

/** Add tool routes here so search engines can index them. */
export const INDEXABLE_PATHS = [
  '/',
  '/image',
  '/super-resolution',
  '/encoder',
  '/timestamp',
  '/spectrogram',
  '/metronome',
  '/symbols',
  '/regex',
  '/fancy-text',
  '/chmod',
  '/base-converter',
  '/data-converter',
  '/calculator',
  '/crontab',
  '/reaction-test',
  '/schulte-table',
  '/pdf',
  '/latex',
  '/color',
  '/mindmap',
  '/about',
] as const;

export function stripLanguagePrefix(pathname: string): string {
  const path = canonicalPath(pathname);
  if (path === '/zh') return '/';
  if (path.startsWith('/zh/')) return path.slice(3) || '/';
  return path;
}

export function languageFromPath(pathname: string): SiteLanguage {
  const path = canonicalPath(pathname);
  return path === '/zh' || path.startsWith('/zh/') ? 'zh' : 'en';
}

export function localizedPath(pathname: string, language: SiteLanguage): string {
  const path = stripLanguagePrefix(pathname);
  if (language === 'en') return path;
  return path === '/' ? '/zh' : `/zh${path}`;
}

export function canonicalPath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

export function canonicalUrl(pathname: string): string {
  const path = canonicalPath(pathname);
  return path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
}

export function isIndexableHost(hostname: string): boolean {
  return hostname === INDEXABLE_HOST;
}

export function isIndexablePath(pathname: string): boolean {
  return (INDEXABLE_PATHS as readonly string[]).includes(stripLanguagePrefix(pathname));
}
