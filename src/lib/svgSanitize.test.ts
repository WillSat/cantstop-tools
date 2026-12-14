import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSafeSvgHref, sanitizeSvgMarkup } from './svgSanitize';

const MALICIOUS_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" style="color:#000000">',
  '<script>alert(2)</script>',
  '<foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror="alert(3)"></body></foreignObject>',
  '<a href="javascript:window.__xss=1"><text>bad</text></a>',
  '<a href="&#106;avascript:alert(1)"><text>encoded</text></a>',
  '<a xlink:href="data:text/html,&lt;script&gt;alert(2)&lt;/script&gt;"><text>data</text></a>',
  '<a href="https://example.com" target="_blank"><text>good</text></a>',
  '<a href="mailto:hello@example.com"><text>mail</text></a>',
  '<use href="#glyph-1" />',
  '<use href="https://evil.example/x.svg#a" />',
  '<rect style="background:url(javascript:alert(1))" width="10" height="10" />',
  '<rect style="color:red" width="10" height="10" />',
  '</svg>',
].join('');

function expectSanitized(markup: string) {
  expect(markup).not.toMatch(/javascript:/i);
  expect(markup).not.toMatch(/<script/i);
  expect(markup).not.toMatch(/foreignObject/i);
  expect(markup).not.toMatch(/\sonload=/i);
  expect(markup).not.toMatch(/\sonerror=/i);
  expect(markup).not.toMatch(/data:text\/html/i);
  expect(markup).not.toMatch(/evil\.example/);
  expect(markup).toContain('https://example.com');
  expect(markup).toContain('mailto:hello@example.com');
  expect(markup).toContain('#glyph-1');
  expect(markup).not.toContain('url(javascript');
}

describe('isSafeSvgHref', () => {
  it('allows http(s), mailto and fragments, and rejects executable schemes', () => {
    expect(isSafeSvgHref('https://example.com/a')).toBe(true);
    expect(isSafeSvgHref('http://example.com')).toBe(true);
    expect(isSafeSvgHref('mailto:a@example.com')).toBe(true);
    expect(isSafeSvgHref('#glyph-1')).toBe(true);
    expect(isSafeSvgHref('javascript:alert(1)')).toBe(false);
    expect(isSafeSvgHref('java\nscript:alert(1)')).toBe(false);
    expect(isSafeSvgHref('data:image/svg+xml,<svg/>')).toBe(false);
    expect(isSafeSvgHref('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeSvgHref('//evil.example/x')).toBe(false);
    expect(isSafeSvgHref('#fragment', false)).toBe(true);
    expect(isSafeSvgHref('https://example.com', false)).toBe(false);
  });
});

describe('sanitizeSvgMarkup', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('removes executable links, scripts, handlers and unsafe styles (DOMParser)', () => {
    const cleaned = sanitizeSvgMarkup(MALICIOUS_SVG);
    expectSanitized(cleaned);
    expect(cleaned).toContain('color:red');
    expect(cleaned).toContain('style="color:#000000"');
    expect(cleaned).toContain('<svg');
  });

  it('applies the conservative regex fallback when DOMParser is unavailable', () => {
    vi.stubGlobal('DOMParser', undefined);
    const cleaned = sanitizeSvgMarkup(MALICIOUS_SVG);
    expectSanitized(cleaned);
    expect(cleaned).toContain('color:red');
  });

  it('returns a parseable SVG document', () => {
    const cleaned = sanitizeSvgMarkup(MALICIOUS_SVG);
    const parsed = new DOMParser().parseFromString(cleaned, 'image/svg+xml');
    expect(parsed.querySelector('parsererror')).toBeNull();
    expect(parsed.documentElement.tagName.toLowerCase()).toBe('svg');
  });
});
