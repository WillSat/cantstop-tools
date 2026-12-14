/**
 * Defensive sanitizer for SVG markup produced by MathJax.
 *
 * MathJax's TeX input includes commands such as `\href`, which are rendered as
 * SVG `<a>` elements. Without a CSP, a `javascript:` URL inside a formula could
 * execute when the formula is clicked, or when the exported SVG is opened
 * standalone. CSP blocks it in production, but exported files and non-CSP
 * contexts must not carry executable links either.
 *
 * The sanitizer:
 *  - removes script-capable elements (`script`, `foreignObject`, `iframe`, …),
 *  - removes all `on*` event handlers,
 *  - keeps `href`/`xlink:href` only for safe HTTP(S)/mailto links on `<a>`
 *    (and `#fragment` references for `<use>` etc.),
 *  - strips CSS `url(...)` / `expression(...)` style values.
 *
 * It uses the browser DOMParser when available and a conservative regex
 * fallback otherwise.
 */

const BLOCKED_ELEMENTS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'handler',
  'listener',
  'annotation',
  'annotation-xml',
  'style',
]);

const SAFE_REMOTE_HREF = /^(?:https?:|mailto:)/i;
const UNSAFE_STYLE = /(?:url\s*\(|expression\s*\(|@import|javascript:)/i;

/** True for http(s), mailto and same-document fragment hrefs. */
export function isSafeSvgHref(value: string, allowRemote = true): boolean {
  // Strip control characters/whitespace browsers ignore inside URL schemes so
  // `java\nscript:` is not treated as a harmless relative link.
  let normalized = '';
  for (const character of value) {
    const code = character.charCodeAt(0);
    if (code > 0x20 && code !== 0x7f) normalized += character;
  }
  if (normalized.startsWith('#')) return true;
  return allowRemote && SAFE_REMOTE_HREF.test(normalized);
}

function cleanAttributes(element: Element, tag: string): void {
  for (const attribute of Array.from(element.attributes)) {
    const name = attribute.name.toLowerCase();
    if (name.startsWith('on')) {
      element.removeAttribute(attribute.name);
      continue;
    }
    if (name === 'href' || name === 'xlink:href' || name === 'src') {
      // Links are only allowed on anchors and only for http(s)/mailto; every
      // other element may only reference a local fragment (e.g. <use>).
      const allowRemote = tag === 'a' && name !== 'src';
      if (!isSafeSvgHref(attribute.value, allowRemote)) {
        element.removeAttribute(attribute.name);
      }
      continue;
    }
    if (name === 'style' && UNSAFE_STYLE.test(attribute.value)) {
      element.removeAttribute(attribute.name);
    }
  }
}

function sanitizeWithDom(markup: string): string | null {
  if (typeof DOMParser === 'undefined') return null;
  let document: Document;
  try {
    document = new DOMParser().parseFromString(markup, 'image/svg+xml');
  } catch {
    return null;
  }
  if (document.querySelector('parsererror')) return null;
  const root = document.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;

  for (const element of Array.from(root.querySelectorAll('*'))) {
    if (!element.isConnected && element !== root) continue;
    const tag = element.tagName.toLowerCase();
    if (BLOCKED_ELEMENTS.has(tag)) {
      element.remove();
      continue;
    }
    cleanAttributes(element, tag);
  }
  cleanAttributes(root, 'svg');
  return new XMLSerializer().serializeToString(root);
}

function sanitizeWithRegex(markup: string): string {
  let result = markup;
  for (const tag of BLOCKED_ELEMENTS) {
    result = result
      .replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), '')
      .replace(new RegExp(`<${tag}\\b[^>]*\\/>`, 'gi'), '');
  }
  result = result.replace(
    /<([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)(\/?)>/g,
    (_whole, rawTag: string, rawAttributes: string, selfClose: string) => {
      const tag = rawTag.toLowerCase();
      let attributes = rawAttributes;
      attributes = attributes.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
      attributes = attributes.replace(
        /\s+(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
        (match, doubleQuoted: string | undefined, singleQuoted: string | undefined) => {
          const value = doubleQuoted ?? singleQuoted ?? '';
          return isSafeSvgHref(value, tag === 'a') ? match : '';
        },
      );
      attributes = attributes.replace(
        /\s+src\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
        (match, doubleQuoted: string | undefined, singleQuoted: string | undefined) => {
          const value = doubleQuoted ?? singleQuoted ?? '';
          return isSafeSvgHref(value, true) ? match : '';
        },
      );
      attributes = attributes.replace(
        /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
        (match, doubleQuoted: string | undefined, singleQuoted: string | undefined) => {
          const value = doubleQuoted ?? singleQuoted ?? '';
          return UNSAFE_STYLE.test(value) ? '' : match;
        },
      );
      return `<${rawTag}${attributes}${selfClose}>`;
    },
  );
  return result;
}

/**
 * Return a safe copy of a single-root SVG document. Never throws: if parsing
 * fails, the conservative regex fallback is applied instead.
 */
export function sanitizeSvgMarkup(markup: string): string {
  const safe = sanitizeWithDom(markup);
  return safe ?? sanitizeWithRegex(markup);
}
