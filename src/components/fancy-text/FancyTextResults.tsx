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
            <span className="font-mono text-[10.5px] text-faint">
              {t(`${results.length} styles`, `${results.length} 种样式`)}
            </span>
          </div>
          <p id={helpId} className="mt-1 text-[10.5px] leading-relaxed text-faint">
            {hasText
              ? t(
                  'Copy a single style, or take all of them at once.',
                  '可单独复制任一风格，也可以一次复制全部。',
                )
              : t('Type some text above to enable copying.', '在上方输入文本后即可复制。')}
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          icon={<CopyIcon size={13} />}
          disabled={!hasText}
          aria-describedby={!hasText ? helpId : undefined}
          onClick={onCopyAll}
        >
          {t('Copy all', '复制全部')}
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {results.map(({ style, value }) => {
          const label = t(style.labelEn, style.labelZh);
          const copyLabel = t(`Copy ${style.labelEn}`, `复制 ${label}`);
          return (
            <article
              key={style.id}
              className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3.5 transition-colors hover:border-line-strong focus-within:border-line-strong"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="mono-label min-w-0 truncate">{label}</h3>
                <IconButton
                  label={copyLabel}
                  onClick={() => onCopyStyle(style, value)}
                  disabled={!hasText}
                  aria-describedby={!hasText ? helpId : undefined}
                  className="-my-1.5 -mr-1.5 shrink-0"
                >
                  <CopyIcon size={13} />
                </IconButton>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-[1.6] text-ink">
                {value ? value : <span className="text-faint">—</span>}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
