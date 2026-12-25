import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import type { TimeFormatResult } from '../../lib/time/timestamp';
import { IconButton } from '../ui/IconButton';
import { CopyIcon } from '../icons';

interface TimestampResultsProps {
  result: TimeFormatResult | null;
  hasError: boolean;
  className?: string;
  onCopy: (label: string, value: string) => void;
}

export function TimestampResults({ result, hasError, className, onCopy }: TimestampResultsProps) {
  const makeRow = (english: string, chinese: string, value: string, hint?: string) => ({
    label: t(english, chinese),
    copyLabel: t(`Copy ${english}`, `复制${chinese}`),
    value,
    hint,
  });
  const rows = result
    ? [
        makeRow('Unix seconds', 'Unix 秒', result.seconds),
        makeRow('Unix milliseconds', 'Unix 毫秒', result.milliseconds),
        makeRow('ISO 8601', 'ISO 8601', result.iso),

        makeRow('RFC 2822', 'RFC 2822', result.rfc2822),
      ]
    : [];

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex min-h-[56px] items-center border-b border-line px-5 py-3.5">
        <h2 className="text-sm font-medium text-ink">{t('Results', '转换结果')}</h2>
      </div>

      {result ? (
        <div className="grid grid-cols-1 gap-px bg-line min-[81.25rem]:grid-cols-2">
          <div className="flex items-center justify-between gap-2 bg-surface px-5 py-5 min-[81.25rem]:col-span-2">
            <div className="min-w-0">
              <p className="text-xs text-muted">
                {t('Local time', '本地时间')} · {result.offset}
              </p>
              <p className="my-1 text-[clamp(1.75rem,4vw,2.75rem)] font-medium tracking-tight tabular-nums">
                {result.local.split(' ')[1]}
              </p>
              <p className="text-xs text-muted">
                {result.local.split(' ')[0]} · {result.localZone}
              </p>
            </div>
            <IconButton
              label={t('Copy Local time', '复制本地时间')}
              onClick={() => onCopy(t('Local time', '本地时间'), result.local)}
            >
              <CopyIcon size={16} />
            </IconButton>
          </div>
          {rows.map((row) => (
            <div key={row.label} className="flex items-center gap-3 bg-surface px-5 py-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:max-[81.25rem]:flex-row sm:gap-2">
                <span className="shrink-0 text-xs text-muted sm:max-[81.25rem]:w-[100px] sm:pt-0.5">
                  {row.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-mono text-sm leading-relaxed text-ink">
                    {row.value}
                  </p>
                  {row.hint ? <p className="mt-0.5 text-[10.5px] text-faint">{row.hint}</p> : null}
                </div>
              </div>
              <IconButton
                label={row.copyLabel}
                onClick={() => onCopy(row.label, row.value)}
                className="-my-1 shrink-0"
              >
                <CopyIcon size={14} />
              </IconButton>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex min-h-[260px] items-center justify-center px-5">
          <p className="text-sm text-muted">
            {hasError
              ? t('Fix the input to see results', '修正输入后显示结果')
              : t('Results appear as you type', '输入后自动显示结果')}
          </p>
        </div>
      )}
    </div>
  );
}
