import { Button } from '../ui/Button';
import { usePwa } from './PwaProvider';
import { t } from '../../lib/i18n';

/**
 * Update prompt.
 *
 * On mobile it renders in normal document flow (between the header and main,
 * per DESIGN §2: no fixed bottom bars on small screens). From `sm` up it
 * becomes a fixed bottom-right card. It sits above the Toast stack offset so
 * the two never overlap and below Toast's z-index.
 */
export function PwaUpdateBanner() {
  const { updateReady, online, applyUpdate, dismissUpdate } = usePwa();
  if (!updateReady || !online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="container-page pt-3 sm:pointer-events-none sm:fixed sm:right-6 sm:bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] sm:z-[88] sm:mx-0 sm:w-auto sm:p-0"
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-float sm:max-w-md">
        <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[11.5px] leading-snug text-ink">
          {t('A new version is available.', '有新版本可用。')}
        </p>
        <Button size="sm" onClick={applyUpdate}>
          {t('Update', '更新')}
        </Button>
        <button
          type="button"
          onClick={dismissUpdate}
          className="inline-flex h-9 shrink-0 items-center rounded-full px-2.5 text-[11.5px] text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          {t('Later', '稍后')}
        </button>
      </div>
    </div>
  );
}
