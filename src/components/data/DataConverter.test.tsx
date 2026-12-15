// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastProvider } from '../ui/Toast';
import { DataConverter } from './DataConverter';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(cleanup);

function renderConverter() {
  return render(
    <ToastProvider>
      <DataConverter />
    </ToastProvider>,
  );
}

function isBefore(first: Node, second: Node): boolean {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('DataConverter', () => {
  it('explains disabled actions and keeps input → actions → output order', () => {
    renderConverter();

    const input = screen.getByLabelText('Input text');
    const output = screen.getByLabelText('Converted output');
    const convert = screen.getByRole('button', { name: 'Convert' }) as HTMLButtonElement;
    const swap = screen.getByRole('button', { name: 'Swap formats' }) as HTMLButtonElement;

    expect(convert.disabled).toBe(true);
    expect(convert.getAttribute('aria-describedby')).toBe('data-convert-help');
    expect(screen.getByText('Paste text or upload a file to enable Convert.')).toBeTruthy();
    expect(swap.disabled).toBe(true);
    expect(screen.getByText('Swap after converting.')).toBeTruthy();

    // DOM order matches the mobile "input → actions → output" reading order.
    expect(isBefore(input, convert)).toBe(true);
    expect(isBefore(convert, output)).toBe(true);

    // Responsive `order-*` utilities arrange the same three blocks on mobile
    // (order-3/4/6) and move the action bar above the split panes on desktop.
    expect(input.parentElement?.className).toContain('order-3');
    expect(convert.closest('.order-4')).not.toBeNull();
    expect(output.parentElement?.className).toContain('order-6');
    expect(convert.closest('.order-4')?.className).toContain('lg:order-2');
  });

  it('converts YAML to JSON, enables copy/download, and swaps formats', () => {
    renderConverter();

    const input = screen.getByLabelText('Input text') as HTMLTextAreaElement;
    const output = screen.getByLabelText('Converted output') as HTMLTextAreaElement;
    const convert = screen.getByRole('button', { name: 'Convert' }) as HTMLButtonElement;

    fireEvent.change(input, { target: { value: 'name: Ada\nroles:\n  - admin' } });
    expect(convert.disabled).toBe(false);
    expect(screen.queryByText('Paste text or upload a file to enable Convert.')).toBeNull();

    fireEvent.click(convert);
    expect(output.value).toContain('"name": "Ada"');
    expect(output.value).toContain('"admin"');

    const copy = screen.getByRole('button', { name: 'Copy output' }) as HTMLButtonElement;
    const download = screen.getByRole('button', { name: 'Download output' }) as HTMLButtonElement;
    expect(copy.disabled).toBe(false);
    expect(download.disabled).toBe(false);
    expect(screen.getByText(/characters$/)).toBeTruthy();

    const swap = screen.getByRole('button', { name: 'Swap formats' }) as HTMLButtonElement;
    expect(swap.disabled).toBe(false);
    fireEvent.click(swap);

    expect((screen.getByLabelText('Input format') as HTMLSelectElement).value).toBe('json');
    expect((screen.getByLabelText('Output format') as HTMLSelectElement).value).toBe('yaml');
    expect((screen.getByLabelText('Input text') as HTMLTextAreaElement).value).toContain(
      '"name": "Ada"',
    );
    expect((screen.getByLabelText('Converted output') as HTMLTextAreaElement).value).toContain(
      'name: Ada',
    );
  });

  it('places conversion errors between the action bar and the output on mobile', () => {
    renderConverter();

    const from = screen.getByLabelText('Input format') as HTMLSelectElement;
    fireEvent.change(from, { target: { value: 'json' } });

    const input = screen.getByLabelText('Input text') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: '{ bad json' } });
    fireEvent.click(screen.getByRole('button', { name: 'Convert' }));

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('Could not parse JSON');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('data-error');

    const convert = screen.getByRole('button', { name: 'Convert' });
    const output = screen.getByLabelText('Converted output');
    expect(isBefore(convert, alert)).toBe(true);
    expect(isBefore(alert, output)).toBe(true);
    expect((output as HTMLTextAreaElement).value).toBe('');
  });

  it('shows CSV delimiter and header controls when the input format is CSV', () => {
    renderConverter();

    const from = screen.getByLabelText('Input format') as HTMLSelectElement;
    fireEvent.change(from, { target: { value: 'csv' } });

    const headerSwitch = screen.getByRole('switch', { name: 'First row is header' });
    expect(headerSwitch.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByLabelText('Delimiter')).toBeTruthy();

    fireEvent.click(headerSwitch);
    expect(headerSwitch.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Applied when reading CSV.')).toBeTruthy();
  });
});

it('reads generated CSV with commas even after importing a semicolon-delimited file', () => {
  renderConverter();
  fireEvent.change(screen.getByLabelText('Input format'), { target: { value: 'csv' } });
  fireEvent.change(screen.getByLabelText('Delimiter'), { target: { value: ';' } });
  fireEvent.change(screen.getByLabelText('Input text'), {
    target: { value: 'name;city\nAda;Paris' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Convert' }));
  const swap = screen.getByRole('button', { name: 'Swap formats' });
  fireEvent.click(swap);
  fireEvent.click(swap);
  expect((screen.getByLabelText('Delimiter') as HTMLSelectElement).value).toBe(',');
  expect(
    JSON.parse((screen.getByLabelText('Converted output') as HTMLTextAreaElement).value),
  ).toEqual([{ name: 'Ada', city: 'Paris' }]);
});
