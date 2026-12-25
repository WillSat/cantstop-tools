import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import type { FancyTextResult, FancyTextStyle } from '../../lib/fancyText';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { CopyIcon } from '../icons';

interface FancyTextResultsProps {
  results: FancyTextResult[];
  hasText: boolean;
  className?: string;
  onCopyStyle: (style: FancyTextStyle, value: string) => void;
  onCopyAll: () => void;
}

export function FancyTextResults({
  results,
  hasText,
  className,
  onCopyStyle,
  onCopyAll,
}: FancyTextResultsProps) {
  const helpId = 'fancy-copy-help';
  return (
    <section className={cn('min-w-0', className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-[13px] font-medium text-ink">{t('Styles', '样式')}</h2>
            <span className="font-mono text-xs text-faint">
              {t(`${results.length} styles`, `${results.length} 种样式`)}
            </span>
          </div>
          <p id={helpId} className="mt-1 text-xs leading-relaxed text-faint">
            {hasText
              ? t(
                  'Copy a single style, or take all of them at once.',
                  '可单独复制任一风格，也可以一次复制全部。',
                )
              : t('Type some text to enable copying.', '输入文本后即可复制。')}
          </p>
        </div>
        <Button
          size="sm"
          variant="primary"
          icon={<CopyIcon size={13} />}
          disabled={!hasText}
          aria-describedby={!hasText ? helpId : undefined}
          onClick={onCopyAll}
        >
          {t('Copy all', '复制全部')}
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] gap-3">
        {results.map(({ style, value }) => {
          const label = t(style.labelEn, style.labelZh);
          const copyLabel = t(`Copy ${style.labelEn}`, `复制 ${label}`);
          return (
            <article
              key={style.id}
              className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-2 gap-y-1 rounded-[20px] border border-line bg-surface px-4 pb-5 pt-3 shadow-panel transition-colors hover:border-line-strong focus-within:border-accent sm:px-5"
            >
              <div className="contents">
                <h3 className="col-start-1 row-start-1 text-[13px] text-muted">{label}</h3>
                <IconButton
                  label={copyLabel}
                  onClick={() => onCopyStyle(style, value)}
                  disabled={!hasText}
                  aria-describedby={!hasText ? helpId : undefined}
                  className="col-start-2 row-start-1"
                >
                  <CopyIcon size={13} />
                </IconButton>
              </div>
              <p className="col-span-2 row-start-2 min-w-0 whitespace-pre-wrap wrap-anywhere text-xl leading-normal sm:text-[1.375rem] text-ink">
                {value ? value : <span className="text-faint">—</span>}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
