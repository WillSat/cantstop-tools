import { test, expect } from '@playwright/test';
import { gotoAndWaitForHeading, trackErrors } from './helpers';
import { readFile } from 'node:fs/promises';

test('switches between all chart kinds, edits a cell, then restores an annotated project', async ({
  page,
}) => {
  const errors = trackErrors(page);
  await gotoAndWaitForHeading(page, '/zh/chart');
  const kinds = page.getByRole('group', { name: '图表类型' }).getByRole('button');
  await expect(kinds).toHaveCount(16);
  const plot = page.locator('.plot-sheet svg');
  for (const button of await kinds.all()) {
    await button.click();
    await expect(plot).toBeVisible();
    expect(await plot.evaluate((s) => s.outerHTML)).not.toMatch(/NaN|Infinity|undefined/);
  }
  await page.getByLabel('载入示例').selectOption('2');
  await page.getByRole('button', { name: '编辑表格' }).click();
  await page.getByLabel('B2', { exact: true }).fill('3.14159');
  await page.getByRole('button', { name: '应用数据' }).click();
  await expect(page.locator('textarea')).toHaveValue(/3\.14159/);
  await page.getByRole('button', { name: '标注', exact: true }).click();
  await page.getByRole('button', { name: '显微镜' }).click();
  await page.getByRole('textbox', { name: '文字' }).fill('Microscopy');
  const note = plot.getByText('Microscopy');
  const rect = (await note.boundingBox())!;
  await page.mouse.move(rect.x + 5, rect.y + 5);
  await page.mouse.down();
  await page.mouse.move(rect.x + 60, rect.y + 20);
  await page.mouse.up();
  expect((await note.boundingBox())!.x - rect.x).toBeCloseTo(55, 0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存工程' }).click();
  const buffer = await readFile(await (await download).path());
  await page.getByRole('button', { name: '删除标注' }).click();
  await expect(note).toHaveCount(0);
  await page
    .locator('input[accept=".json"]')
    .setInputFiles({ name: 'test.json', buffer, mimeType: 'application/json' });
  await expect(note).toBeVisible();
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await page.getByLabel(/按系列分面/).check();
  await page.getByLabel('透明背景').check();
  await page.getByLabel('PNG 倍率').selectOption('4');
  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 PNG · 4×' }).click();
  const bytes = await readFile(await (await png).path());
  expect(bytes.readUInt32BE(16)).toBe(3360);
  expect(bytes.readUInt32BE(20)).toBe(1040);
  expect(errors).toEqual([]);
});

test('heatmap color scales export valid colors and controls fit mobile widths', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/chart');
  await page.getByLabel('Load example').selectOption('4');
  for (const i of [0, 1, 2, 3]) {
    await page.getByLabel('Color scale').selectOption(String(i));
    const xml = await page.locator('.plot-sheet svg').evaluate((s) => s.outerHTML);
    expect(xml).not.toMatch(/NaN|Infinity|undefined/);
    expect(xml).toContain('linearGradient');
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const label of ['Data', 'Axes', 'Style', 'Notes']) {
      await page.getByRole('button', { name: label, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
  }
});

test('chart guide previews each type without changing input and lets users try and undo examples', async ({
  page,
}) => {
  const errors = trackErrors(page);
  await gotoAndWaitForHeading(page, '/zh/chart');
  const input = page.locator('textarea');
  const original = 'X,组A,组B\n1,10,11\n2,20,14\n3,17,19';
  await input.fill(original);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('选图指南').click();
  const guide = page.getByRole('dialog');
  const choices = guide.getByRole('group', { name: '图表类型' }).getByRole('button');
  await expect(choices).toHaveCount(16);
  for (const item of await choices.all()) {
    await item.click();
    await expect(guide.locator('svg[role="img"]')).toBeVisible();
    await expect(guide.locator('tr')).toHaveCount(4);
  }
  await page.keyboard.press('Escape');
  await expect(input).toHaveValue(original);
  await expect(button('折线图')).toHaveAttribute('aria-pressed', 'true');
  await button('选图指南').click();
  await guide.getByRole('button', { name: '小提琴' }).click();
  await button('使用当前数据').click();
  await expect(button('小提琴')).toHaveAttribute('aria-pressed', 'true');
  await expect(input).toHaveValue(original);
  await page.setViewportSize({ width: 320, height: 640 });
  await button('选图指南').click();
  await guide.getByLabel('浏览图表').selectOption('heat');
  await button('试用示例').click();
  await expect(input).not.toHaveValue(original);
  await button('撤销').click();
  await expect(input).toHaveValue(original);
  expect(errors).toEqual([]);
});

test('chart repairs bad cells and axis settings without losing data, zoom only changes the preview', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.locator('textarea');
  await input.fill('X,A,B\n1,3,4\n2,5,NA');
  await expect(page.getByRole('alert')).toContainText('C3');
  await button('Edit table').click();
  await expect(page.getByLabel('C3')).toBeFocused();
  await page.getByLabel('B2').evaluate((node) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '10\t15\n14\t21');
    node.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByLabel('C3')).toHaveValue('21');
  await page.getByLabel('B2').press('Enter');
  await expect(page.getByLabel('B3')).toBeFocused();
  await button('Apply data').click();
  const original = await input.inputValue();
  await button('Axes').click();
  await page.getByLabel('Y maximum').fill('9');
  await button('Use auto axes').click();
  await button('Data').click();
  await expect(input).toHaveValue(original);
  const figure = page.locator('.plot-sheet svg');
  const width = (await figure.boundingBox())!.width;
  await button('Enlarge').click();
  expect((await figure.boundingBox())!.width).toBeGreaterThan(width);
  await expect(figure).toHaveAttribute('width', '840');
  await button('Fit preview').click();
  expect((await figure.boundingBox())!.width).toBeCloseTo(width);
  await button('Clear').click();
  await expect(page.getByText('Start with your data')).toBeVisible();
  await button('Try Line example').click();
  await expect(figure).toBeVisible();
});

test('chart retains selected data and styles through edits, column deletion and undo', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/zh/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.locator('textarea');
  await input.fill('X,A,B\nx,1,10\ny,3,10');
  await page.getByLabel('B · 线型').selectOption('3');
  await button('饼图').click();
  const column = page.getByLabel('数值列');
  await column.selectOption('1');
  await input.fill('X,A,B\nx,2,10\ny,3,10');
  await expect(column).toHaveValue('1');
  await button('编辑表格').click();
  await page.getByLabel('C2', { exact: true }).fill('30');
  await button('应用数据').click();
  await expect(column).toHaveValue('1');
  await expect(page.getByText('x 75.0%')).toBeVisible();
  await button('编辑表格').click();
  await button('删除列 B').click();
  await button('应用数据').click();
  await expect(column).toHaveValue('0');
  await expect(page.getByText('x 75.0%')).toBeVisible();
  await button('撤销').click();
  await expect(column).toHaveValue('1');
  await button('重做').click();
  await button('折线图').click();
  await expect(page.getByLabel('B · 线型')).toHaveValue('3');
});

test('chart preserves error bands and axis limits across types and contains rotated labels', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.getByLabel('Load example').selectOption('2');
  await button('Axes').click();
  await page.getByLabel('Y maximum').fill('25');
  await button('Pie').click();
  await button('Data').click();
  await expect(page.getByLabel('Value column').locator('option')).toHaveText([
    'Group A',
    'Group B',
  ]);
  await button('Line').click();
  await expect(page.getByLabel('Uncertainty')).toHaveValue('2');
  await button('Axes').click();
  await expect(page.getByLabel('Y maximum')).toHaveValue('25');
  await button('Notes').click();
  await button('Text').click();
  await page.getByRole('textbox', { name: 'Text' }).fill('Edge annotation');
  await page.getByLabel('Angle (°)').press('Home');
  await page.getByLabel('X (%)').press('End');
  await page.getByLabel('Y (%)').press('Home');
  const plot = page.locator('.plot-sheet svg');
  const bounds = (await plot.boundingBox())!;
  const note = (await plot.getByText('Edge annotation').boundingBox())!;
  expect(note.x + note.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  expect(note.y).toBeGreaterThanOrEqual(bounds.y);
  const download = page.waitForEvent('download');
  await button('Export SVG').click();
  const xml = await readFile(await (await download).path(), 'utf8');
  expect(xml).toContain('Edge annotation');
  expect(xml).not.toMatch(/outline|cursor:|NaN|Infinity/);
});

test('chart offers a categorical scatter axis, preserves valid limits and ignores stale file reads', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const input = page.locator('textarea');
  const data = 'X,Y\nA,1\nB,2';
  await input.fill(data);
  await button('Scatter').click();
  await button('Use category labels').click();
  await button('Axes').click();
  await page.getByLabel('Y value').fill('1.5');
  await page.getByLabel('Y maximum').fill('1');
  await button('Use auto axes').click();
  await expect(page.getByLabel('Y value')).toHaveValue('1.5');
  await expect(page.getByLabel('X scale')).toHaveValue('1');
  await button('Data').click();
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = async function () {
      await new Promise((resolve) =>
        window.addEventListener('resume-file', resolve, { once: true }),
      );
      return original.call(this);
    };
  });
  await page
    .locator('input[accept=".csv,.tsv,.txt"]')
    .setInputFiles({ name: 'first.csv', mimeType: 'text/csv', buffer: Buffer.from('X,Y\nC,3') });
  await input.fill(data + '\nD,4');
  await page.evaluate(async () => {
    window.dispatchEvent(new Event('resume-file'));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(input).toHaveValue(data + '\nD,4');
});

test('chart labels avoid the axis, markers and each other across font sizes, facets and bars', async ({
  page,
}) => {
  await gotoAndWaitForHeading(page, '/zh/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('字体').click();
  await page.getByLabel('显示数值').check();
  const sheet = page.locator('.plot-sheet svg');
  const check = async () => {
    await page.evaluate(() => document.fonts.ready);
    const labels = sheet.locator('[data-value-labels] text:not([visibility=hidden])');
    await expect(labels).toHaveCount(24);
    const overlap = await sheet.evaluate((svg) => {
      const boxes = (s: string) =>
        Array.from(svg.querySelectorAll(s)).map((el) => el.getBoundingClientRect());
      const values = boxes('[data-value-labels] text:not([visibility=hidden])');
      const marks = boxes('circle[fill="transparent"]');
      return values.some((a, i) =>
        [...values.slice(i + 1), ...marks].some(
          (b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
        ),
      );
    });
    expect(overlap).toBeFalsy();
  };
  await check();
  const first = sheet.locator('circle[fill="transparent"]').first();
  const edge = await sheet.locator('[data-value-labels] text').first().boundingBox();
  expect(edge!.x + edge!.width).toBeLessThan((await first.boundingBox())!.x);
  expect(edge!.x).toBeGreaterThan(
    (await sheet.locator('path[stroke="#344149"]').first().boundingBox())!.x,
  );
  await page.getByRole('combobox', { name: '主字体', exact: true }).selectOption('7');
  await page.getByRole('slider', { name: '字号 (px)' }).press('End');
  await check();
  await page.getByLabel(/按系列分面/).check();
  await check();
  await button('柱状图').click();
  await check();
  await page.setViewportSize({ width: 320, height: 690 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('chart embeds selected typefaces and exports editable positioned values', async ({ page }) => {
  const errors = trackErrors(page);
  await gotoAndWaitForHeading(page, '/chart');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.getByLabel('Chart title').fill('Model scores');
  await button('Fonts').click();
  await page.getByRole('combobox', { name: 'Typeface', exact: true }).selectOption('6');
  await page.getByLabel('Chinese text').selectOption('2');
  await page.getByText('Set fonts by element', { exact: true }).click();
  await page.getByLabel('Title & panel letter').selectOption('7');
  await page.getByLabel('Show values').check();
  const download = async (name: string) => {
    const file = page.waitForEvent('download');
    await button(name).click();
    return readFile(await (await file).path());
  };
  const xml = (await download('Export SVG')).toString();
  const data = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
    return {
      family: doc.documentElement.getAttribute('font-family'),
      heading: doc.querySelector('text')?.getAttribute('font-family'),
      fonts: doc.querySelector('style')?.textContent?.match(/data:font\/woff2;base64,/g)?.length,
      labels: doc.querySelectorAll('[data-value-labels] text[transform]').length,
    };
  }, xml);
  expect(data.family).toContain('STIXGeneral');
  expect(data.family).toContain('Songti SC');
  expect(data.heading).toContain('DejaVu Sans');
  expect(data.fonts).toBe(2);
  expect(data.labels).toBe(24);
  const png = await download('Export PNG · 2×');
  expect(png.readUInt32BE(16)).toBe(1680);
  await button('Reset type').click();
  await expect(page.locator('.plot-sheet svg')).toHaveAttribute('font-family', /Arial/);
  await button('Undo').click();
  await expect(page.locator('.plot-sheet svg')).toHaveAttribute('font-family', /STIXGeneral/);
  expect(errors).toEqual([]);
});
