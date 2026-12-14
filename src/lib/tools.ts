/**
 * Tool registry — single source of truth for tool copy, routing, sitemap and SEO metadata.
 *
 * `src/data/tools.json` holds the data. This module types it, flattens it and
 * derives route metadata for both the client (`usePageMeta`) and the Worker
 * (static HTML fallback meta).
 */
import rawRegistry from '../data/tools.json';

/** Bilingual copy pair: `[english, chinese]`. */
export type Copy = readonly [english: string, chinese: string];

export interface ToolEntry {
  /** Stable display index, e.g. `00`. Kept stable across reordering. */
  index: string;
  /** App route path, e.g. `/image`. */
  to: string;
  title: Copy;
  description: Copy;
  /** Longer SEO description; falls back to `description` when omitted. */
  metaDescription?: Copy;
  tags: readonly Copy[];
  featured?: boolean;
  /** Defaults to `true`. Set to `false` to keep a tool out of the sitemap and indexable paths. */
  indexable?: boolean;
}

export interface ToolCategory {
  id: string;
  category: Copy;
  tools: readonly ToolEntry[];
}

/** A flattened tool entry with its parent category attached. */
export interface ToolDefinition extends ToolEntry {
  categoryId: string;
  category: Copy;
}

export interface RouteMeta {
  title: Copy;
  description: Copy;
}

const registry = rawRegistry as unknown as { categories: readonly ToolCategory[] };

/**
 * Tool naming standard:
 * - English is Title Case. Converters end with "Converter", calculators with
 *   "Calculator", testers/tests with "Tester"/"Test", generators with
 *   "Generator"; format lists use " / " and no arrows.
 * - Chinese pairs each suffix: 转换 / 计算 / 测试 / 生成器. 转换 and 计算 take
 *   no extra 器. Established object names (节拍器, 舒尔特方格) stay as-is.
 * - The card title, page heading and meta title must use the same name.
 */
export const TOOL_CATEGORIES: readonly ToolCategory[] = registry.categories;

export const TOOL_DEFS: readonly ToolDefinition[] = TOOL_CATEGORIES.flatMap((group) =>
  group.tools.map((tool) => ({
    ...tool,
    categoryId: group.id,
    category: group.category,
  })),
);

export const TOOL_PATHS: readonly string[] = TOOL_DEFS.map((tool) => tool.to);

/** Homepage copy, used by `usePageMeta` and the Worker's static fallback HTML. */
export const HOME_META = {
  title: ['Cantstop Tools · Browser-native toolbox', 'Cantstop Tools · 浏览器本地工具箱'],
  description: [
    'A browser-native toolbox for image cropping, collage, grid slicing and format conversion, live spectrograms, metronome, encoding and encryption, timestamps, Unicode symbols, regex testing, chmod, fancy text, base conversion, CSV / JSON / YAML / properties data conversion, advanced calculation and equation solving, crontab schedules, reaction timing and attention tests, PDF metadata, page editing and password protection, LaTeX formula rendering with transparent SVG export, a visual color converter with palettes, a full-screen local-first mind map, and browser-local AI image super resolution with self-hosted Real-ESRGAN models. No uploads; everything runs locally.',
    '浏览器本地工具箱：图片裁剪、拼图、宫格切图与格式转换、实时声谱图、节拍器、编码与加密、时间戳转换、特殊符号、正则表达式测试、Chmod 权限计算、特殊字体生成器、进制转换、CSV / JSON / YAML / Properties 数据格式转换、高级计算与方程求解、Crontab 执行时间计算、反应速度测试、舒尔特方格，PDF 元数据查看与页面编辑、加解密，LaTeX 公式渲染与透明 SVG 导出，可视化颜色转换与配色工具，全屏本地思维导图，以及基于自托管 Real-ESRGAN 模型的本地 AI 图片超分辨率。无需上传，所有处理都在本地完成。',
  ],
} as const satisfies RouteMeta;

export const ABOUT_META = {
  title: ['About · Cantstop Tools', '关于 · Cantstop Tools'],
  description: [
    'About Cantstop Tools: a browser-native toolbox with no uploads and no account. Source code, support the author, and acknowledgements for the open-source projects used by this site.',
    '关于 Cantstop Tools：无需上传、无需账号的浏览器本地工具箱。包含源码入口、赞赏作者，以及本站使用的开源项目鸣谢。',
  ],
} as const satisfies RouteMeta;

/** Logical route paths that search engines may index: home, indexable tools, about. */
export const INDEXABLE_PATHS: readonly string[] = [
  '/',
  ...TOOL_DEFS.filter((tool) => tool.indexable !== false).map((tool) => tool.to),
  '/about',
];

const TOOL_BY_PATH: ReadonlyMap<string, ToolDefinition> = new Map(
  TOOL_DEFS.map((tool) => [tool.to, tool] as const),
);

/**
 * Normalize a browser pathname to a logical route path:
 * strips query/hash, trailing slashes and the `/zh` language prefix.
 */
export function normalizeRoutePath(pathname: string): string {
  let path = (pathname || '/').split(/[?#]/, 1)[0] || '/';
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/+$/, '') || '/';
  if (path === '/zh') path = '/';
  else if (path.startsWith('/zh/')) path = path.slice(3) || '/';
  if (path === '/index.html') path = '/';
  return path;
}

export function getToolByPath(pathname: string): ToolDefinition | undefined {
  return TOOL_BY_PATH.get(normalizeRoutePath(pathname));
}

/**
 * Route-specific metadata for `/`, `/about` and every registered tool path.
 * Accepts language-prefixed (`/zh/...`), trailing-slash and query-bearing paths.
 * Returns `null` for unknown routes.
 */
export function getRouteMeta(pathname: string): RouteMeta | null {
  const path = normalizeRoutePath(pathname);
  if (path === '/') return HOME_META;
  if (path === '/about') return ABOUT_META;
  const tool = TOOL_BY_PATH.get(path);
  if (!tool) return null;
  return {
    title: [`${tool.title[0]} · Cantstop Tools`, `${tool.title[1]} · Cantstop Tools`],
    description: tool.metaDescription ?? tool.description,
  };
}
