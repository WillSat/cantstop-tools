export const SITE_ORIGIN = 'https://cantstop.win';
export const INDEXABLE_HOST = 'cantstop.win';
export const SITE_NAME = 'Cantstop Tools';

/** Add tool routes here so search engines can index them. */
export const INDEXABLE_PATHS = [
  '/',
  '/image',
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
  '/about',
] as const;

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
  return (INDEXABLE_PATHS as readonly string[]).includes(canonicalPath(pathname));
}
