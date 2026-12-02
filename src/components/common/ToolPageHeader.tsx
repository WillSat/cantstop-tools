import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from '../icons';
import { t } from '../../lib/i18n';

export function ToolPageHeader({ title, help }: { title: string; help?: ReactNode }) {
  return (
    <>
      <Link
        to="/"
        className="group inline-flex h-8 items-center gap-2 rounded-full border border-line bg-surface/80 pl-1.5 pr-3 text-[10.5px] text-muted shadow-sm transition-colors hover:border-line-strong hover:text-ink"
      >
        <span className="flex size-5 items-center justify-center rounded-full bg-sunken text-ink transition-colors group-hover:bg-accent-soft">
          <ArrowLeftIcon size={11} />
        </span>
        {t('Back to home', '返回首页')}
      </Link>
      <div className="mt-6 flex items-center gap-3 sm:mt-7">
        <h1 className="display text-[clamp(2rem,4.6vw,2.9rem)] text-ink">{title}</h1>
        {help}
      </div>
    </>
  );
}
