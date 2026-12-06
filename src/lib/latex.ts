import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';
import type { LiteElement } from 'mathjax-full/js/adaptors/lite/Element.js';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const tex = new TeX({ packages: AllPackages });
const svg = new SVG({ fontCache: 'none' });
const html = mathjax.document('', { InputJax: tex, OutputJax: svg });

export interface LatexRenderResult {
  svg: string;
  width: number;
  height: number;
}

const EXPORT_SCALE = 2;

function dimensions(svgTag: string): { width: number; height: number } {
  const widthMatch = svgTag.match(/\bwidth="([\d.]+)ex"/);
  const heightMatch = svgTag.match(/\bheight="([\d.]+)ex"/);
  if (widthMatch && heightMatch) {
    return {
      width: Math.max(1, Math.round(Number.parseFloat(widthMatch[1]) * 8 * EXPORT_SCALE)),
      height: Math.max(1, Math.round(Number.parseFloat(heightMatch[1]) * 8 * EXPORT_SCALE)),
    };
  }
  const viewBox = svgTag.match(/\bviewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/);
  if (viewBox) {
    return {
      width: Math.max(1, Math.round((Number.parseFloat(viewBox[3]) / 1000) * 16 * EXPORT_SCALE)),
      height: Math.max(1, Math.round((Number.parseFloat(viewBox[4]) / 1000) * 16 * EXPORT_SCALE)),
    };
  }
  return { width: 320, height: 120 };
}

/**
 * Typeset LaTeX to a standalone, transparent SVG string.
 * MathLive handles the editable field; MathJax handles export so glyphs are
 * real vector paths rather than text in an HTML foreignObject.
 */
export function renderLatexToSvg(latex: string): LatexRenderResult {
  const source = latex.trim();
  if (!source) throw new Error('Formula is empty');

  const node = html.convert(source, {
    display: true,
    em: 16,
    ex: 8,
    containerWidth: 1200,
  });
  const output = adaptor.outerHTML(node as LiteElement);
  if (output.includes('data-mjx-error') || output.includes('<merror')) {
    throw new Error('LaTeX syntax error');
  }

  const svgMatch = output.match(/<svg[\s\S]*?<\/svg>/);
  if (!svgMatch) throw new Error('Could not render this formula');

  const opening = svgMatch[0].match(/<svg[^>]*>/)?.[0] ?? '';
  const { width, height } = dimensions(opening);
  let markup = svgMatch[0];
  markup = markup.replace(
    /<svg([^>]*)>/,
    (_match, attributes: string) => {
      let next = attributes
        .replace(/\s(width|height|style)="[^"]*"/g, '')
        .replace(/\s(role|focusable)="[^"]*"/g, '');
      next += ` width="${width}" height="${height}" style="color:#000000;max-width:100%;height:auto"`;
      if (!/\bxmlns=/.test(next)) next += ' xmlns="http://www.w3.org/2000/svg"';
      return `<svg${next}>`;
    },
  );
  return { svg: markup, width, height };
}
