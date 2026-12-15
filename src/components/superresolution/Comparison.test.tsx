// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Comparison } from './Comparison';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('compares in place, falls back to the thumbnail and releases the source URL', () => {
  const revokeObjectURL = vi.fn();
  const createObjectURL = vi.fn(() => 'blob:source');
  vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
  const file = new File(['image'], 'source.png');
  const { unmount } = render(
    <Comparison original={file} resultUrl="blob:result" thumbnail="data:image/png;base64,AA==" />,
  );
  const original = screen.getByAltText('Source image');
  expect(createObjectURL).toHaveBeenCalledWith(file);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '72' } });
  expect(original.parentElement?.style.clipPath).toBe('inset(0 28% 0 0)');
  expect(createObjectURL).toHaveBeenCalledTimes(1);
  fireEvent.error(original);
  expect(screen.getByAltText('Source thumbnail')).toBeTruthy();
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:source');
  unmount();
  expect(revokeObjectURL).toHaveBeenCalledTimes(1);
});
