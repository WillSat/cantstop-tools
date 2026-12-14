import type { RefObject } from 'react';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { MM_GLASS as GLASS } from './mindmapStyles';
import { FitViewIcon } from './MindMapIcons';

export interface MindMapZoomControlsProps {
  hidden: boolean;
  zoomLabelRef: RefObject<HTMLSpanElement | null>;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
}

/** Bottom-right zoom and fit-to-content bar. */
export function MindMapZoomControls({
  hidden,
  zoomLabelRef,
  onZoomOut,
  onZoomIn,
  onFit,
}: MindMapZoomControlsProps) {
  return (
    <div
      data-mm-ui
      className={cn(
        'mm-safe-bottom pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-end p-3 sm:p-5',
        hidden && 'hidden',
      )}
    >
      <div
        className={cn(
          GLASS,
          'pointer-events-auto flex w-fit shrink-0 items-center gap-0.5 self-end rounded-2xl p-1.5 sm:self-auto',
        )}
      >
        <button
          type="button"
          onClick={onZoomOut}
          aria-label={t('Zoom out', '缩小')}
          title={t('Zoom out', '缩小')}
          className="flex size-9 items-center justify-center rounded-lg text-[14px] text-[rgb(var(--mm-ink)/0.60)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
        >
          −
        </button>
        <span
          ref={zoomLabelRef}
          className="w-10 text-center font-mono text-[9px] text-[rgb(var(--mm-ink)/0.55)]"
        >
          100%
        </span>
        <button
          type="button"
          onClick={onZoomIn}
          aria-label={t('Zoom in', '放大')}
          title={t('Zoom in', '放大')}
          className="flex size-9 items-center justify-center rounded-lg text-[14px] text-[rgb(var(--mm-ink)/0.60)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
        >
          +
        </button>
        <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
        <button
          type="button"
          onClick={onFit}
          aria-label={t('Fit to content', '适应内容')}
          title={t('Fit to content', '适应内容')}
          className="flex size-9 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.55)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
        >
          <FitViewIcon size={16} />
        </button>
      </div>
    </div>
  );
}
