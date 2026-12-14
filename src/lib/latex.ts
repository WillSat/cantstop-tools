import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';
import { STATE } from 'mathjax-full/js/core/MathItem.js';
import { SerializedMmlVisitor } from 'mathjax-full/js/core/MmlTree/SerializedMmlVisitor.js';
import type { LiteElement } from 'mathjax-full/js/adaptors/lite/Element.js';
import type { MmlNode } from 'mathjax-full/js/core/MmlTree/MmlNode.js';
import { sanitizeSvgMarkup } from './svgSanitize';

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);

const tex = new TeX({ packages: AllPackages });
const svg = new SVG({ fontCache: 'none' });
const html = mathjax.document('', { InputJax: tex, OutputJax: svg });
const mmlVisitor = new SerializedMmlVisitor();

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
  markup = markup.replace(/<svg([^>]*)>/, (_match, attributes: string) => {
    let next = attributes
      .replace(/\s(width|height|style)="[^"]*"/g, '')
      .replace(/\s(role|focusable)="[^"]*"/g, '');
    next += ` width="${width}" height="${height}" style="color:#000000;max-width:100%;height:auto"`;
    if (!/\bxmlns=/.test(next)) next += ' xmlns="http://www.w3.org/2000/svg"';
    return `<svg${next}>`;
  });
  return { svg: sanitizeSvgMarkup(markup), width, height };
}

/**
 * Render an inline formula to SVG. Width and height stay in ex units so the
 * formula follows the node's font size when it is placed inline.
 */
export function renderLatexToInlineSvg(latex: string): string {
  const source = latex.trim();
  if (!source) throw new Error('Formula is empty');
  const node = html.convert(source, {
    display: false,
    em: 16,
    ex: 8,
    containerWidth: 1200,
  });
  const output = adaptor.outerHTML(node as LiteElement);
  if (output.includes('data-mjx-error') || output.includes('<merror')) {
    throw new Error('LaTeX syntax error');
  }
  const svg = output.match(/<svg[\s\S]*?<\/svg>/)?.[0];
  if (!svg) throw new Error('Could not render this formula');
  const markup = svg.replace(/<svg([^>]*)>/, (_match, attributes: string) => {
    const style = attributes.match(/\sstyle="([^"]*)"/)?.[1] ?? '';
    let next = attributes.replace(/\s(style|role|focusable)="[^"]*"/g, '');
    next += ` style="${style};color:inherit;display:inline-block;max-width:100%;height:auto"`;
    if (!/\bxmlns=/.test(next)) next += ' xmlns="http://www.w3.org/2000/svg"';
    return `<svg${next}>`;
  });
  return sanitizeSvgMarkup(markup);
}

function elementChildren(element: Element): Element[] {
  return Array.from(element.children);
}

function previousElement(element: Element): Element | null {
  let previous = element.previousSibling;
  while (previous && previous.nodeType !== 1) previous = previous.previousSibling;
  return (previous as Element | null) ?? null;
}

function hasDescendant(element: Element, tagName: string): boolean {
  if (element.tagName === tagName) return true;
  return Array.from(element.childNodes).some(
    (child) => child.nodeType === 1 && hasDescendant(child as Element, tagName),
  );
}

function unwrap(element: Element): void {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) parent.insertBefore(element.firstChild, element);
  parent.removeChild(element);
}

/**
 * mhchem uses zero-width phantoms as alignment bases for subscripts and
 * superscripts. MathML-to-OMML converters drop the phantom but keep its
 * placeholder glyph, which turns H2O into HX2O (or an invisible-base script).
 * Move the script onto the preceding element before converting.
 */
function sanitizeMathML(mathml: string): string {
  const document = new DOMParser().parseFromString(mathml, 'application/xml');
  const math = document.documentElement;

  Array.from(math.querySelectorAll('semantics')).forEach(unwrap);
  Array.from(math.querySelectorAll('annotation')).forEach((node) =>
    node.parentNode?.removeChild(node),
  );

  Array.from(math.querySelectorAll('msub, msup, msubsup')).forEach((script) => {
    const children = elementChildren(script);
    const base = children[0];
    if (!base || !hasDescendant(base, 'mphantom')) return;
    const previous = previousElement(script);
    if (!previous) {
      const empty = document.createElement('mrow');
      script.replaceChild(empty, base);
      return;
    }
    const replacement = document.createElement(script.tagName);
    previous.parentNode?.removeChild(previous);
    replacement.appendChild(previous);
    for (const child of children.slice(1)) replacement.appendChild(child);
    script.parentNode?.replaceChild(replacement, script);
  });

  let padded = math.querySelector('mpadded');
  while (padded) {
    unwrap(padded);
    padded = math.querySelector('mpadded');
  }
  let phantom = math.querySelector('mphantom');
  while (phantom) {
    phantom.parentNode?.removeChild(phantom);
    phantom = math.querySelector('mphantom');
  }

  return new XMLSerializer().serializeToString(math);
}

/**
 * Typeset LaTeX to MathML using the same MathJax configuration as the preview.
 * This keeps mhchem chemistry and the other TeX packages available to DOCX
 * generation instead of relying on MathLive's narrower converter.
 */
export function latexToMathML(latex: string): string {
  const source = latex.trim();
  if (!source) throw new Error('Formula is empty');
  const root = html.convert(source, {
    display: true,
    end: STATE.COMPILED,
    em: 16,
    ex: 8,
    containerWidth: 1200,
  }) as MmlNode;
  const serialized = mmlVisitor.visitTree(root);
  if (serialized.includes('merror')) throw new Error('LaTeX syntax error');
  return sanitizeMathML(serialized);
}
