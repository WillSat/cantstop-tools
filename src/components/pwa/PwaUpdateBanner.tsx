import { Button } from '../ui/Button';
import { usePwa } from './PwaProvider';
import { t } from '../../lib/i18n';

export function PwaUpdateBanner() {
  const { updateReady, online, applyUpdate, dismissUpdate } = usePwa();
  if (!updateReady || !online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-[88] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-float sm:inset-x-auto sm:right-6 sm:mx-0"
    >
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
        className="shrink-0 px-1 text-[11px] text-muted transition-colors hover:text-ink"
      >
        {t('Later', '稍后')}
      </button>
    </div>
  );
}
