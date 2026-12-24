import { useLayoutEffect, useRef } from 'react';
import type { Figure } from '../../lib/chartFigure';

// A later file choice, an edit or leaving the editor supersedes a pending read.
export function useImportRequest(figure: Figure) {
  const active = useRef<symbol | null>(null);
  useLayoutEffect(
    () => () => {
      active.current = null;
    },
    [figure],
  );
  return () => {
    const request = Symbol();
    active.current = request;
    return () => active.current === request;
  };
}
