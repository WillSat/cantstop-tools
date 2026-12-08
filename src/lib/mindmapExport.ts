import {
  MINDMAP_THEMES,
  canvasBackgroundColor,
  canvasFontFamily,
  type MindMapAppearance,
  type MindMapLayout,
} from './mindmap';
import { getLanguage } from './i18n';

function themeHue(theme: number): number {
  return MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, theme))]?.hue ?? 201;
}

function stripFormulaMarkers(text: string): string {
  return text.replace(/\$([^$]*)\$/g, '$1');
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

function wrapText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const clean = stripFormulaMarkers(text);
  if (clean.length === 0) return [''];
  const tokens =
    clean.match(
      /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+|\s+/g,
    ) ?? [];
  const lines: string[] = [];
  let current = '';
  for (const token of tokens) {
    if (context.measureText(token).width > maxWidth) {
      for (const character of token) {
        const next = current + character;
        if (context.measureText(next).width > maxWidth && current) {
          lines.push(current);
          current = character;
        } else {
          current = next;
        }
      }
      continue;
    }
    const next = current + token;
    if (context.measureText(next).width > maxWidth && current) {
      lines.push(current.trimEnd());
      current = token.trimStart();
    } else {
      current = next;
    }
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines.length > 0 ? lines : [''];
}

export async function renderMindMapImage(
  layout: MindMapLayout,
  appearance: MindMapAppearance,
  dark: boolean,
  format: 'webp' | 'png' = 'webp',
): Promise<{ blob: Blob; extension: 'webp' | 'png'; width: number; height: number }> {
  const padding = 80;
  const minX = layout.bounds.minX - padding;
  const minY = layout.bounds.minY - padding;
  const worldWidth = Math.max(1, layout.bounds.maxX - layout.bounds.minX + padding * 2);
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
    const hue = themeHue(edge.theme);
    const path = new Path2D(edge.path);
    context.save();
    context.strokeStyle = `hsl(${hue} 55% 60% / 0.28)`;
    context.lineWidth = 6.4;
    context.lineCap = 'round';
    context.stroke(path);
    context.strokeStyle = `hsl(${hue} 62% 72% / 0.54)`;
    context.lineWidth = 2.3;
    context.stroke(path);
    context.restore();
  }

  for (const item of layout.nodes) {
    const root = item.depth === 0;
    const hue = themeHue(item.theme);
    const step = Math.min(3, Math.max(0, item.depth - 1));
    const lightness = 85 + step * 3;
    const surface = root ? `hsl(${hue} 44% 42%)` : `hsl(${hue} 34% ${lightness}%)`;
    const inkColor = root ? '#fffdf5' : `hsl(${hue} 30% 18%)`;
    const multiline =
      item.node.text.includes('\n') || item.height > (root ? 132 : 92) + 1;
    const left = item.x - item.width / 2;
    const top = item.y - item.height / 2;
    const radius = 32;

    context.save();
    roundedRect(context, left, top, item.width, item.height, radius);
    context.fillStyle = surface;
    context.fill();
    if (!root) {
      context.strokeStyle = `hsl(${hue} 30% 32% / 0.24)`;
      context.lineWidth = 2;
      context.stroke();
    }
    context.clip();

    const horizontal = multiline ? 16 : 32;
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
    const paragraphs = item.node.text.split('\n');
    const paragraphLines = paragraphs.map((line) => wrapText(context, line, contentWidth));
    const totalLines = paragraphLines.reduce((sum, lines) => sum + lines.length, 0);
    const paragraphGap = paragraphs.length > 1 ? (paragraphs.length - 1) * 14 : 0;
    const textHeight = totalLines * lineHeight + paragraphGap;
    const areaTop = textTop;
    const areaBottom = top + item.height - bottomPadding;
    let y = areaTop + Math.max(0, (areaBottom - areaTop - textHeight) / 2) + lineHeight / 2;

    context.font = `${weight} ${fontSize}px ${fontFamily}`;
    context.fillStyle = inkColor;
    context.textAlign = multiline ? 'left' : 'center';
    const textX = multiline ? left + horizontal : left + item.width / 2;
    paragraphs.forEach((_, paragraphIndex) => {
      if (paragraphIndex > 0) {
        context.save();
        context.strokeStyle = root
          ? 'rgba(255,255,255,0.22)'
          : `hsl(${hue} 30% 34% / 0.16)`;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(left + horizontal, y - lineHeight / 2 + 6);
        context.lineTo(left + item.width - horizontal, y - lineHeight / 2 + 6);
        context.stroke();
        context.restore();
        y += 14;
      }
      for (const line of paragraphLines[paragraphIndex]) {
        context.fillText(line, textX, y);
        y += lineHeight;
      }
    });
    context.restore();
  }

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
