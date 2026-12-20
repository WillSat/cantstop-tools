/*
 * Route table module: it exports lazy page references and route metadata
 * constants rather than React components, so Fast Refresh's component-only
 * export rule does not apply.
 */
/* eslint-disable react-refresh/only-export-components */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { TOOL_DEFS, type ToolDefinition } from './lib/tools';

export type ToolPageComponent = LazyExoticComponent<ComponentType>;

/**
 * Route path → lazily loaded page component.
 *
 * Every registered tool in `src/data/tools.json` must have an entry here;
 * `TOOL_ROUTES` throws during module evaluation if one is missing, and
 * `src/lib/tools.test.ts` checks the same invariant.
 */
export const TOOL_PAGE_COMPONENTS: Readonly<Record<string, ToolPageComponent>> = {
  '/image-privacy': lazy(() => import('./pages/PrivacyPage')),
  '/chart': lazy(() => import('./pages/ChartPage')),
  '/color-test': lazy(() => import('./pages/ColorTestPage')),
  '/color-vision-test': lazy(() => import('./pages/ColorVisionPage')),
  '/screen-test': lazy(() => import('./pages/ScreenPage')),
  '/mindmap': lazy(() =>
    import('./pages/MindMapPage').then((module) => ({ default: module.MindMapPage })),
  ),
  '/image': lazy(() =>
    import('./pages/ImageStudioPage').then((module) => ({ default: module.ImageStudioPage })),
  ),
  '/super-resolution': lazy(() =>
    import('./pages/SuperResolutionPage').then((module) => ({
      default: module.SuperResolutionPage,
    })),
  ),
  '/pdf': lazy(() => import('./pages/PdfPage').then((module) => ({ default: module.PdfPage }))),
  '/spectrogram': lazy(() =>
    import('./pages/SpectrogramPage').then((module) => ({ default: module.SpectrogramPage })),
  ),
  '/metronome': lazy(() =>
    import('./pages/MetronomePage').then((module) => ({ default: module.MetronomePage })),
  ),
  '/encoder': lazy(() =>
    import('./pages/EncoderPage').then((module) => ({ default: module.EncoderPage })),
  ),
  '/timestamp': lazy(() =>
    import('./pages/TimestampPage').then((module) => ({ default: module.TimestampPage })),
  ),
  '/symbols': lazy(() =>
    import('./pages/SymbolsPage').then((module) => ({ default: module.SymbolsPage })),
  ),
  '/regex': lazy(() =>
    import('./pages/RegexPage').then((module) => ({ default: module.RegexPage })),
  ),
  '/fancy-text': lazy(() =>
    import('./pages/FancyTextPage').then((module) => ({ default: module.FancyTextPage })),
  ),
  '/reaction-test': lazy(() =>
    import('./pages/ReactionTestPage').then((module) => ({ default: module.ReactionTestPage })),
  ),
  '/schulte-table': lazy(() =>
    import('./pages/SchulteTablePage').then((module) => ({ default: module.SchulteTablePage })),
  ),
  '/chmod': lazy(() =>
    import('./pages/ChmodPage').then((module) => ({ default: module.ChmodPage })),
  ),
  '/base-converter': lazy(() =>
    import('./pages/BaseConverterPage').then((module) => ({
      default: module.BaseConverterPage,
    })),
  ),
  '/data-converter': lazy(() =>
    import('./pages/DataConverterPage').then((module) => ({
      default: module.DataConverterPage,
    })),
  ),
  '/calculator': lazy(() =>
    import('./pages/CalculatorPage').then((module) => ({ default: module.CalculatorPage })),
  ),
  '/crontab': lazy(() =>
    import('./pages/CrontabPage').then((module) => ({ default: module.CrontabPage })),
  ),
  '/latex': lazy(() =>
    import('./pages/LatexPage').then((module) => ({ default: module.LatexPage })),
  ),
  '/world-clock': lazy(() =>
    import('./pages/WorldClockPage').then((module) => ({ default: module.WorldClockPage })),
  ),
  '/date-calculator': lazy(() =>
    import('./pages/DateCalculatorPage').then((module) => ({ default: module.DateCalculatorPage })),
  ),
  '/unicode-inspector': lazy(() =>
    import('./pages/UnicodeInspectorPage').then((module) => ({
      default: module.UnicodeInspectorPage,
    })),
  ),
  '/timer': lazy(() =>
    import('./pages/TimerPage').then((module) => ({ default: module.TimerPage })),
  ),
  '/random': lazy(() =>
    import('./pages/RandomPage').then((module) => ({ default: module.RandomPage })),
  ),
  '/color': lazy(() =>
    import('./pages/ColorPage').then((module) => ({ default: module.ColorPage })),
  ),
};

export const ABOUT_PAGE_COMPONENT: ToolPageComponent = lazy(() =>
  import('./pages/AboutPage').then((module) => ({ default: module.AboutPage })),
);

export interface ToolRoute {
  /** Logical path, e.g. `/image`. */
  path: string;
  /** Path relative to the router basename, e.g. `image`. */
  routePath: string;
  tool: ToolDefinition;
  Component: ToolPageComponent;
}

/**
 * Tools that render full-screen outside `SiteLayout` (no header/footer).
 * Kept here next to the route table rather than in the copy registry.
 */
export const FULLSCREEN_TOOL_PATHS: readonly string[] = ['/mindmap'];

export const TOOL_ROUTES: readonly ToolRoute[] = TOOL_DEFS.map((tool) => {
  const Component = TOOL_PAGE_COMPONENTS[tool.to];
  if (!Component) {
    throw new Error(`No page component registered for tool route "${tool.to}".`);
  }
  return {
    path: tool.to,
    routePath: tool.to.replace(/^\//, ''),
    tool,
    Component,
  };
});

const FULLSCREEN_PATH_SET = new Set(FULLSCREEN_TOOL_PATHS);

/** Tool routes rendered inside `SiteLayout`. */
export const LAYOUT_TOOL_ROUTES: readonly ToolRoute[] = TOOL_ROUTES.filter(
  (route) => !FULLSCREEN_PATH_SET.has(route.path),
);

/** Tool routes rendered outside `SiteLayout` (own full-screen Suspense fallback). */
export const FULLSCREEN_TOOL_ROUTES: readonly ToolRoute[] = TOOL_ROUTES.filter((route) =>
  FULLSCREEN_PATH_SET.has(route.path),
);

export interface RedirectRoute {
  from: string;
  to: string;
}

/** Legacy aliases kept for old links and bookmarks. */
export const REDIRECT_ROUTES: readonly RedirectRoute[] = [
  { from: '/index.html', to: '/' },
  { from: '/image-converter', to: '/image?tab=convert' },
  { from: '/image-cropper', to: '/image?tab=crop' },
  { from: '/csv-json', to: '/data-converter' },
  { from: '/config-converter', to: '/data-converter' },
];

/** Every non-wildcard path handled by the router, for tests and audits. */
export const ROUTE_PATHS: readonly string[] = [
  '/',
  ...TOOL_ROUTES.map((route) => route.path),
  ...REDIRECT_ROUTES.map((route) => route.from),
  '/about',
];
