import { cn } from '../../lib/utils';
import type { TimeFormatResult } from '../../lib/time/timestamp';
import { IconButton } from '../ui/IconButton';
import { CopyIcon } from '../icons';

interface TimestampResultsProps {
  result: TimeFormatResult | null;
  hasError: boolean;
  className?: string;
  onCopy: (label: string, value: string) => void;
}

export function TimestampResults({
  result,
  hasError,
  className,
  onCopy,
}: TimestampResultsProps) {
  const rows = result
    ? [
        { label: 'Unix 秒', value: result.seconds },
        { label: 'Unix 毫秒', value: result.milliseconds },
        { label: 'ISO 8601', value: result.iso },
        {
          label: '本地时间',
          value: result.local,
          hint: `${result.localZone} · ${result.offset}`,
        },
        { label: 'RFC 2822', value: result.rfc2822 },
      ]
    : [];

  return (
    <div className={cn('min-w-0', className)}>
      <div className="flex min-h-[56px] items-center border-b border-line px-5 py-3.5">
        <h2 className="text-[13px] font-medium text-ink">转换结果</h2>
      </div>

      {result ? (
        <div className="divide-y divide-line">
          {rows.map((row) => (
            <div key={row.label} className="flex items-start gap-3 px-5 py-3.5">
              <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:gap-3">
                <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-faint sm:w-[76px] sm:pt-0.5">
                  {row.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-mono text-[11.5px] leading-relaxed text-ink">
                    {row.value}
                  </p>
                  {row.hint ? <p className="mt-0.5 text-[9.5px] text-faint">{row.hint}</p> : null}
                </div>
              </div>
              <IconButton
                label={`复制${row.label}`}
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
          <p className="text-[11px] text-faint">
            {hasError ? '修正输入后显示结果' : '输入后自动显示结果'}
          </p>
        </div>
      )}
    </div>
  );
}
