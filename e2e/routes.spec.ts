import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { ALL_ROUTES, ZH_ROUTES } from './helpers';

/**
 * Production-build route audit across mobile, tablet and desktop widths.
 *
 * For every route and width the test asserts:
 * - the document title and a single visible `<h1>` exist (and `<html lang>` matches the URL language),
 * - no horizontal document overflow,
 * - no interactive control is pushed outside the viewport or clipped by an
 *   `overflow: hidden` ancestor,
 * - no console errors or uncaught page errors occur.
 *
 * `out` is structured so a failure names the offending route, width and control.
 */
const AUDIT_LAYOUT = () => {
  const vw = window.innerWidth;
  const issues: { kind: string; detail: string }[] = [];

  const visible = (el: Element): boolean => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0.5 && rect.height > 0.5;
  };

  const inSrOnly = (el: Element): boolean => {
    let node: Element | null = el;
    while (node && node !== document.body) {
      if (node.classList.contains('sr-only')) return true;
      node = node.parentElement;
    }
    return false;
  };

  const describe = (el: Element): string => {
    const tag = el.tagName.toLowerCase();
    const label = el.getAttribute('aria-label') || el.getAttribute('title') || '';
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const id = el.id ? `#${el.id}` : '';
    return `${tag}${id}${label ? `[${label}]` : ''}${text ? ` "${text}"` : ''}`;
  };

  const container = document.querySelector('.tool-page');
  if (container) {
    const compact = container.classList.contains('container-compact');
    const pageWidth = document.documentElement.clientWidth;
    const target = compact ? Math.min(840, pageWidth) : pageWidth;
    const rect = container.getBoundingClientRect();
    if (Math.abs(rect.width - target) > 1 || Math.abs(rect.left - (pageWidth - target) / 2) > 1) {
      issues.push({
        kind: 'page-width',
        detail: `width=${rect.width} left=${rect.left} expected=${target}`,
      });
    }
    const style = getComputedStyle(container);
    const expected = target - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // The tab strip on image and PDF tools hugs its buttons above the mobile breakpoint.
    const workspace = container.querySelector(
      ':scope > div:not(.sr-only, [role="tablist"]), :scope > section',
    );
    if (workspace && Math.abs(workspace.getBoundingClientRect().width - expected) > 1) {
      issues.push({
        kind: 'workspace-width',
        detail: `width=${workspace.getBoundingClientRect().width} expected=${expected}`,
      });
    }
  }

  const docOverflow = document.documentElement.scrollWidth - vw;
  if (docOverflow > 1) {
    issues.push({
      kind: 'document-overflow',
      detail: `scrollWidth=${document.documentElement.scrollWidth} viewport=${vw}`,
    });
  }

  const interactive =
    'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="option"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';

  for (const el of Array.from(document.querySelectorAll(interactive))) {
    if (!visible(el) || inSrOnly(el) || el.closest('[aria-hidden="true"]')) continue;
    const rect = el.getBoundingClientRect();

    if (rect.right > vw + 1.5 || rect.left < -1.5) {
      let insideHorizontalScroller = false;
      let ancestor = el.parentElement;
      while (ancestor && ancestor !== document.body) {
        const style = getComputedStyle(ancestor);
        if (
          /(auto|scroll)/.test(style.overflowX) &&
          ancestor.scrollWidth > ancestor.clientWidth + 1
        ) {
          insideHorizontalScroller = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (!insideHorizontalScroller) {
        issues.push({
          kind: 'outside-viewport',
          detail: `${describe(el)} rect=[${Math.round(rect.left)}, ${Math.round(rect.right)}] viewport=${vw}`,
        });
      }
    }

    let ancestor = el.parentElement;
    while (ancestor && ancestor !== document.body) {
      const style = getComputedStyle(ancestor);
      const box = ancestor.getBoundingClientRect();
      const clipsX = /(hidden|clip)/.test(style.overflowX);
      const clipsY = /(hidden|clip)/.test(style.overflowY);
      if (clipsX || clipsY) {
        const left = box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
        const top = box.top + parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
        const right =
          box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight);
        const bottom =
          box.bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom);
        const clipped =
          (clipsX && (rect.left < left - 2.5 || rect.right > right + 2.5)) ||
          (clipsY && (rect.top < top - 2.5 || rect.bottom > bottom + 2.5));
        if (clipped) {
          issues.push({
            kind: 'clipped-control',
            detail: `${describe(el)} clipped by ${describe(ancestor)}`,
          });
        }
        break;
      }
      if (
        /(auto|scroll)/.test(style.overflowX) &&
        ancestor.scrollWidth > ancestor.clientWidth + 1 &&
        rect.left >= box.left - 1 &&
        rect.right <= box.right + 1
      ) {
        break;
      }
      ancestor = ancestor.parentElement;
    }
  }

  return issues;
};

const ROUTES = [...ALL_ROUTES, ...ZH_ROUTES];

async function auditRoute(page: Page, route: string, width: number): Promise<void> {
  const errors: string[] = [];
  const onConsole = (message: ConsoleMessage) => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`);
  };
  const onPageError = (error: Error) => errors.push(`pageerror: ${error.message}`);
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  try {
    await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('h1', { state: 'visible', timeout: 20_000 });
    await page.waitForTimeout(200);

    const meta = await page.evaluate(() => {
      const headings = Array.from(document.querySelectorAll('h1')).filter((el) => {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return (
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0
        );
      });
      return {
        title: document.title,
        lang: document.documentElement.lang,
        h1Count: headings.length,
        h1Text: (headings[0]?.textContent ?? '').replace(/\s+/g, ' ').trim(),
      };
    });
    const issues = await page.evaluate(AUDIT_LAYOUT);
    const isZh = route === '/zh' || route.startsWith('/zh/');

    const problems: string[] = [];
    expect(meta.title.trim(), `${route}: title`).not.toBe('');
    expect(meta.title, `${route}: title mentions site`).toContain('Cantstop Tools');
    expect(meta.h1Count, `${route}: one visible h1`).toBe(1);
    expect(meta.h1Text, `${route}: h1 text`).not.toBe('');
    expect(meta.lang, `${route}: html lang`).toBe(isZh ? 'zh-CN' : 'en');
    if (isZh) {
      expect(/[\u4e00-\u9fff]/.test(meta.h1Text), `${route}: Chinese h1`).toBe(true);
    }
    if (issues.length > 0) {
      problems.push(
        ...issues.map(
          (issue: { kind: string; detail: string }) => `${issue.kind}: ${issue.detail}`,
        ),
      );
    }
    if (errors.length > 0) problems.push(...errors);
    expect(problems, `${route} @ ${width}px`).toEqual([]);
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
  }
}

for (const width of [320, 390, 768, 1280, 1920]) {
  test.describe(`route audit @ ${width}px`, () => {
    test.use({ viewport: { width, height: width <= 390 ? 844 : width <= 768 ? 1024 : 900 } });
    test.setTimeout(180_000);

    test('all routes render with valid metadata, no overflow, no clipping and no errors', async ({
      page,
    }) => {
      for (const route of ROUTES) {
        await auditRoute(page, route, width);
      }
    });
  });
}
