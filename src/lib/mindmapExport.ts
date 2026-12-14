import {
  buildMindMapBackupPayload,
  buildMindMapExportPayload,
  canvasBackgroundColor,
  canvasFontFamily,
  splitNodeTextLines,
  type MindMapAppearance,
  type MindMapDocument,
  type MindMapFileRecord,
  type MindMapLayout,
} from './mindmap';
import { MINDMAP_SHARED_HUE } from './mindmapPage';
import { getLanguage } from './i18n';
import { getLatexMetrics } from './latexMetrics';

export const MINDMAP_IMAGE_PADDING = 80;

function highlightNodeColors(dark: boolean): {
  surface: string;
  ink: string;
  border: string;
} {
  return dark
    ? {
        surface: 'hsl(43 48% 24%)',
        ink: 'hsl(45 90% 84%)',
        border: 'hsl(43 75% 58% / 0.82)',
      }
    : {
        surface: 'hsl(45 72% 82%)',
        ink: 'hsl(40 65% 20%)',
        border: 'hsl(42 65% 45% / 0.78)',
      };
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

interface FormulaGraphic {
  image: HTMLImageElement;
  url: string;
  width: number;
  height: number;
}

interface RichToken {
  kind: 'text' | 'formula';
  text?: string;
  graphic?: FormulaGraphic;
  width: number;
  height: number;
}

interface RichLine {
  tokens: RichToken[];
  width: number;
  height: number;
}

function formulaCacheKey(source: string, fontSize: number, ink: string): string {
  return `${fontSize}|${ink}|${source}`;
}

function parseEx(value: string | undefined): number {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

async function loadFormulaGraphic(
  source: string,
  fontSize: number,
  ink: string,
  scale: number,
  renderSvg: (source: string) => string,
): Promise<FormulaGraphic | null> {
  try {
    let svg = renderSvg(source);
    const widthEx = parseEx(svg.match(/width="([\d.]+)ex"/)?.[1]);
    const heightEx = parseEx(svg.match(/height="([\d.]+)ex"/)?.[1]);
    const metrics = getLatexMetrics(source, fontSize);
    const width = metrics
      ? metrics.width + 4
      : Math.max(fontSize * 0.8, widthEx * fontSize * 0.5 + 4);
    const height = metrics ? metrics.height : Math.max(fontSize, heightEx * fontSize * 0.5);
    const pixelWidth = Math.max(1, Math.ceil(width * scale));
    const pixelHeight = Math.max(1, Math.ceil(height * scale));
    svg = svg
      .replace(/currentColor/g, ink)
      .replace(/width="[^"]*"/, `width="${pixelWidth}"`)
      .replace(/height="[^"]*"/, `height="${pixelHeight}"`);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const image = new Image();
    image.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Formula render failed'));
      image.src = url;
    });
    return { image, url, width, height };
  } catch {
    return null;
  }
}

function buildRichTokens(
  context: CanvasRenderingContext2D,
  line: string,
  fontSize: number,
  ink: string,
  graphics: Map<string, FormulaGraphic>,
): RichToken[] {
  const tokens: RichToken[] = [];
  for (const part of line.split(/(\$[^$\n]+\$)/g)) {
    if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
      const source = part.slice(1, -1);
      const graphic = graphics.get(formulaCacheKey(source, fontSize, ink));
      if (graphic) {
        tokens.push({
          kind: 'formula',
          graphic,
          width: graphic.width,
          height: graphic.height,
        });
      } else {
        const text = source;
        tokens.push({
          kind: 'text',
          text,
          width: context.measureText(text).width,
          height: fontSize * 1.3,
        });
      }
      continue;
    }
    const textTokens =
      part.match(
        /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g,
      ) ?? [];
    for (const text of textTokens) {
      tokens.push({
        kind: 'text',
        text,
        width: context.measureText(text).width,
        height: fontSize * 1.3,
      });
    }
  }
  return tokens;
}

function wrapRichTokens(
  context: CanvasRenderingContext2D,
  tokens: RichToken[],
  maxWidth: number,
  lineHeight: number,
): RichLine[] {
  const lines: RichToken[][] = [];
  let current: RichToken[] = [];
  let currentWidth = 0;

  const flush = () => {
    while (
      current.length > 0 &&
      current[current.length - 1].kind === 'text' &&
      /^\s+$/.test(current[current.length - 1].text ?? '')
    ) {
      currentWidth -= current[current.length - 1].width;
      current.pop();
    }
    if (current.length > 0) lines.push(current);
    current = [];
    currentWidth = 0;
  };

  const append = (token: RichToken) => {
    if (token.kind === 'text' && /^\s+$/.test(token.text ?? '') && current.length === 0) {
      return;
    }
    if (current.length > 0 && currentWidth + token.width > maxWidth) {
      flush();
      if (token.kind === 'text' && /^\s+$/.test(token.text ?? '')) return;
    }
    if (token.kind === 'text' && token.width > maxWidth && current.length === 0) {
      for (const character of token.text ?? '') {
        const charToken: RichToken = {
          kind: 'text',
          text: character,
          width: context.measureText(character).width,
          height: token.height,
        };
        append(charToken);
      }
      return;
    }
    current.push(token);
    currentWidth += token.width;
  };

  for (const token of tokens) append(token);
  flush();

  if (lines.length === 0) lines.push([]);
  return lines.map((lineTokens) => {
    const width = lineTokens.reduce((sum, token) => sum + token.width, 0);
    const height = lineTokens.reduce((max, token) => Math.max(max, token.height), lineHeight);
    return { tokens: lineTokens, width, height };
  });
}

export async function renderMindMapImage(
  layout: MindMapLayout,
  appearance: MindMapAppearance,
  dark: boolean,
  format: 'webp' | 'png' = 'webp',
  options: { minWorldWidth?: number } = {},
): Promise<{ blob: Blob; extension: 'webp' | 'png'; width: number; height: number }> {
  const padding = MINDMAP_IMAGE_PADDING;
  const minX = layout.bounds.minX - padding;
  const minY = layout.bounds.minY - padding;
  const worldWidth = Math.max(
    1,
    options.minWorldWidth ?? 0,
    layout.bounds.maxX - layout.bounds.minX + padding * 2,
  );
  const worldHeight = Math.max(1, layout.bounds.maxY - layout.bounds.minY + padding * 2);
  const baseScale = 8;
  const maxDimension = 16384;
  const maxPixels = 80_000_000;
  const scale = Math.max(
    1,
    Math.min(
      baseScale,
      maxDimension / Math.max(worldWidth, worldHeight),
      Math.sqrt(maxPixels / Math.max(1, worldWidth * worldHeight)),
    ),
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(worldWidth * scale));
  canvas.height = Math.max(1, Math.round(worldHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.scale(scale, scale);
  context.translate(-minX, -minY);

  const background = canvasBackgroundColor(appearance.background, dark);
  const fontFamily = canvasFontFamily(appearance.font);
  const ink = dark ? '236,233,224' : '30,34,28';

  const formulaSpecs = new Map<string, { source: string; fontSize: number; ink: string }>();
  for (const item of layout.nodes) {
    const root = item.depth === 0;
    const shared = item.tone === 'shared';
    const highlighted = !root && item.node.highlighted === true;
    const highlight = highlightNodeColors(dark);
    const hue = highlighted ? 43 : shared ? MINDMAP_SHARED_HUE : item.hue;
    const fontSize = root ? 32 : 25;
    const inkColor = root
      ? '#fffdf5'
      : highlighted
        ? highlight.ink
        : dark
          ? shared
            ? `hsl(${hue} 50% 88%)`
            : `hsl(${hue} 35% 88%)`
          : `hsl(${hue} 30% 18%)`;
    for (const match of item.node.text.matchAll(/\$([^$\n]+)\$/g)) {
      const source = match[1];
      const key = formulaCacheKey(source, fontSize, inkColor);
      if (!formulaSpecs.has(key)) {
        formulaSpecs.set(key, { source, fontSize, ink: inkColor });
      }
    }
  }
  const formulaGraphics = new Map<string, FormulaGraphic>();
  const formulaUrls: string[] = [];
  if (formulaSpecs.size > 0) {
    try {
      const latex = await import('./latex');
      await Promise.all(
        [...formulaSpecs.entries()].map(async ([key, spec]) => {
          const graphic = await loadFormulaGraphic(
            spec.source,
            spec.fontSize,
            spec.ink,
            scale,
            latex.renderLatexToInlineSvg,
          );
          if (graphic) {
            formulaGraphics.set(key, graphic);
            formulaUrls.push(graphic.url);
          }
        }),
      );
    } catch {
      /* fall back to plain source text if MathJax is unavailable */
    }
  }

  context.fillStyle = background;
  context.fillRect(minX, minY, worldWidth, worldHeight);

  // Background texture is drawn as plain geometry so it rasterizes consistently.
  const pattern = appearance.pattern;
  if (pattern !== 'none') {
    context.save();
    context.strokeStyle = `rgba(${ink},0.14)`;
    context.fillStyle = `rgba(${ink},0.2)`;
    context.lineWidth = 1;
    if (pattern === 'dots') {
      for (let x = Math.floor(minX / 30) * 30; x < minX + worldWidth; x += 30) {
        for (let y = Math.floor(minY / 30) * 30; y < minY + worldHeight; y += 30) {
          context.beginPath();
          context.arc(x + 1, y + 1, 1, 0, Math.PI * 2);
          context.fill();
        }
      }
    } else if (pattern === 'horizontal') {
      for (let y = Math.floor(minY / 16) * 16; y < minY + worldHeight; y += 16) {
        context.beginPath();
        context.moveTo(minX, y);
        context.lineTo(minX + worldWidth, y);
        context.stroke();
      }
    } else if (pattern === 'diagonal') {
      for (let i = Math.floor((minY - minX) / 16) * 16; i < minY - minX + worldWidth; i += 16) {
        context.beginPath();
        context.moveTo(minX, minY + i);
        context.lineTo(minX + worldHeight, minY + i + worldHeight);
        context.stroke();
      }
    } else if (pattern === 'grid') {
      for (let x = Math.floor(minX / 28) * 28; x < minX + worldWidth; x += 28) {
        context.beginPath();
        context.moveTo(x, minY);
        context.lineTo(x, minY + worldHeight);
        context.stroke();
      }
      for (let y = Math.floor(minY / 28) * 28; y < minY + worldHeight; y += 28) {
        context.beginPath();
        context.moveTo(minX, y);
        context.lineTo(minX + worldWidth, y);
        context.stroke();
      }
    }
    context.restore();
  }

  // Soft outer edges plus a crisp core, matching the on-screen branches.
  for (const edge of layout.edges) {
    const sharedTone = edge.tone === 'shared';
    const pathTone = edge.tone === 'path';
    const hue = sharedTone ? MINDMAP_SHARED_HUE : edge.hue;
    const path = new Path2D(edge.path);
    context.save();
    context.lineCap = 'round';
    context.setLineDash(edge.dotted ? [7, 9] : []);
    if (pathTone) {
      context.strokeStyle = 'hsl(210 10% 52% / 0.22)';
      context.lineWidth = 4.2;
      context.stroke(path);
      context.strokeStyle = 'hsl(210 10% 46% / 0.48)';
      context.lineWidth = 1.8;
    } else {
      context.strokeStyle = `hsl(${hue} 55% 60% / ${sharedTone ? 0.24 : 0.28})`;
      context.lineWidth = sharedTone ? 5.6 : 6.4;
      context.stroke(path);
      context.strokeStyle = `hsl(${hue} 62% ${sharedTone ? 54 : 72}% / ${sharedTone ? 0.62 : 0.54})`;
      context.lineWidth = 2.3;
    }
    context.stroke(path);
    context.setLineDash([]);
    context.restore();
  }

  for (const item of layout.nodes) {
    const root = item.depth === 0;
    const shared = item.tone === 'shared';
    const highlighted = !root && item.node.highlighted === true;
    const highlight = highlightNodeColors(dark);
    const hue = highlighted ? 43 : shared ? MINDMAP_SHARED_HUE : item.hue;
    const step = Math.min(3, Math.max(0, item.depth - 1));
    const surface = highlighted
      ? highlight.surface
      : root
        ? `hsl(${hue} 44% 42%)`
        : dark
          ? shared
            ? `hsl(${hue} 24% ${24 - step * 2}%)`
            : `hsl(${hue} 30% ${20 + step * 2}%)`
          : shared
            ? `hsl(${hue} 34% ${87 - step * 2}%)`
            : `hsl(${hue} 34% ${85 + step * 3}%)`;
    const inkColor = root
      ? '#fffdf5'
      : highlighted
        ? highlight.ink
        : dark
          ? shared
            ? `hsl(${hue} 50% 88%)`
            : `hsl(${hue} 35% 88%)`
          : `hsl(${hue} 30% 18%)`;
    const multiline = item.multiline;
    const compact = item.compact === true;
    const left = item.x - item.width / 2;
    const top = item.y - item.height / 2;
    const radius = 32;

    context.save();
    roundedRect(context, left, top, item.width, item.height, radius);
    context.fillStyle = surface;
    context.fill();
    if (!root) {
      context.strokeStyle = highlighted
        ? highlight.border
        : dark
          ? shared
            ? `hsl(${hue} 45% 65% / 0.38)`
            : `hsl(${hue} 40% 60% / 0.30)`
          : `hsl(${hue} 30% 32% / ${shared ? 0.28 : 0.24})`;
      context.lineWidth = 2;
      context.stroke();
    }
    context.clip();

    const horizontal = multiline || compact ? 16 : 32;
    const topPadding = multiline ? 16 : root ? 16 : 16;
    const bottomPadding = multiline ? 16 : root ? 20 : 16;
    const contentWidth = Math.max(40, item.width - horizontal * 2 - (root ? 0 : 4));
    const fontSize = root ? 32 : 25;
    const weight = root ? 600 : 500;
    const lineHeight = fontSize * (root ? 1.25 : 1.3);
    context.font = `${weight} ${fontSize}px ${fontFamily}`;
    context.textBaseline = 'middle';

    let textTop = top + topPadding;
    if (root) {
      context.font = `500 16px ${fontFamily}`;
      context.fillStyle = inkColor;
      context.globalAlpha = 0.55;
      context.textAlign = 'left';
      context.fillText(
        (getLanguage() === 'zh' ? '根节点' : 'ROOT').toUpperCase(),
        left + 32,
        top + topPadding + 8,
      );
      context.globalAlpha = 1;
      textTop = top + topPadding + 28;
    }

    context.font = `${weight} ${fontSize}px ${fontFamily}`;
    const paragraphs = splitNodeTextLines(item.node.text);
    const richParagraphs = paragraphs.map((line) =>
      wrapRichTokens(
        context,
        buildRichTokens(context, line, fontSize, inkColor, formulaGraphics),
        contentWidth,
        lineHeight,
      ),
    );
    const paragraphGap = paragraphs.length > 1 ? (paragraphs.length - 1) * 14 : 0;
    const paragraphHeights = richParagraphs.map((lines) =>
      lines.reduce((sum, line) => sum + line.height, 0),
    );
    const textHeight = paragraphHeights.reduce((sum, height) => sum + height, 0) + paragraphGap;
    const areaTop = textTop;
    const areaBottom = top + item.height - bottomPadding;
    let y = areaTop + Math.max(0, (areaBottom - areaTop - textHeight) / 2);

    context.font = `${weight} ${fontSize}px ${fontFamily}`;
    context.fillStyle = inkColor;
    context.textAlign = 'left';
    richParagraphs.forEach((lines, paragraphIndex) => {
      if (paragraphIndex > 0) {
        context.save();
        context.strokeStyle = root ? 'rgba(255,255,255,0.22)' : `hsl(${hue} 30% 34% / 0.16)`;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(left + horizontal, y + 6);
        context.lineTo(left + item.width - horizontal, y + 6);
        context.stroke();
        context.restore();
        y += 14;
      }
      for (const line of lines) {
        const centerY = y + line.height / 2;
        let x = multiline ? left + horizontal : left + item.width / 2 - line.width / 2;
        for (const token of line.tokens) {
          if (token.kind === 'formula' && token.graphic) {
            context.drawImage(
              token.graphic.image,
              x,
              centerY - token.graphic.height / 2,
              token.graphic.width,
              token.graphic.height,
            );
          } else if (token.text) {
            context.fillText(token.text, x, centerY);
          }
          x += token.width;
        }
        y += line.height;
      }
    });
    context.restore();
  }

  for (const url of formulaUrls) URL.revokeObjectURL(url);

  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    });

  if (format === 'png') {
    const png = await encode('image/png');
    if (png) {
      return {
        blob: png,
        extension: 'png',
        width: canvas.width,
        height: canvas.height,
      };
    }
    throw new Error('Image export failed');
  }

  const webp = await encode('image/webp', 0.95);
  if (webp?.type === 'image/webp') {
    return {
      blob: webp,
      extension: 'webp',
      width: canvas.width,
      height: canvas.height,
    };
  }
  const png = await encode('image/png');
  if (png) {
    return {
      blob: png,
      extension: 'png',
      width: canvas.width,
      height: canvas.height,
    };
  }
  throw new Error('Image export failed');
}

export function downloadBlobFile(blob: Blob, name: string, extension: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name.replace(/\.[^.]+$/, '') || 'mind-map'}.${extension}`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Download a single map as a portable JSON document. */
export function exportMindMap(doc: MindMapDocument): void {
  const blob = new Blob([JSON.stringify(buildMindMapExportPayload(doc), null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.download = `mind-map-${stamp}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Download every known map in one restorable backup JSON file. */
export function exportMindMapBackup(records: MindMapFileRecord[]): void {
  const blob = new Blob([JSON.stringify(buildMindMapBackupPayload(records), null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  anchor.download = `mind-map-backup-${stamp}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}
