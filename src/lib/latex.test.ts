import { describe, expect, it } from 'vitest';
import { renderLatexToInlineSvg, renderLatexToSvg } from './latex';

describe('LaTeX SVG output', () => {
  it('renders a normal formula to a standalone SVG', () => {
    const result = renderLatexToSvg(String.raw`\frac{1}{2}+\sqrt{2}`);
    expect(result.svg).toContain('<svg');
    expect(result.svg).toContain('width=');
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
  });

  it('removes executable javascript links from exported and inline SVGs', () => {
    const matrix = String.raw`\href{javascript:window.__xss=1}{click}`;
    const standalone = renderLatexToSvg(matrix);
    expect(standalone.svg).not.toMatch(/javascript:/i);
    expect(standalone.svg).not.toMatch(/__xss/);
    expect(standalone.svg).not.toMatch(/\shref=/);

    const inline = renderLatexToInlineSvg(matrix);
    expect(inline).not.toMatch(/javascript:/i);
    expect(inline).not.toMatch(/__xss/);
  });

  it('keeps safe web links in the SVG output', () => {
    const safe = renderLatexToSvg(String.raw`\href{https://example.com}{link}`);
    expect(safe.svg).toContain('https://example.com');
  });
});
