import { cn, formatNumber } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { IconButton } from '../ui/IconButton';
import { AlertIcon, CopyIcon } from '../icons';
import type { ConversionResult, CsvJsonMode, LocalizedMessage } from '../../lib/csvJson';

interface CsvJsonOutputProps {
  mode: CsvJsonMode;
  result: ConversionResult | null;
  error: LocalizedMessage | null;
  className?: string;
  onCopy: () => void;
}

export function CsvJsonOutput({ mode, result, error, className, onCopy }: CsvJsonOutputProps) {
  const outputLabel = mode === 'csv-to-json' ? 'JSON' : 'CSV';
  const rowsEn = result?.rows === 1 ? '1 row' : `${formatNumber(result?.rows ?? 0)} rows`;
  const rowsZh = `${formatNumber(result?.rows ?? 0)} 行`;
  const columnsEn =
    result?.columns === 1 ? '1 column' : `${formatNumber(result?.columns ?? 0)} columns`;
  const columnsZh = `${formatNumber(result?.columns ?? 0)} 列`;
  const statusMessage =
    result && !error
      ? t(
          `Converted: ${rowsEn}, ${columnsEn}.`,
          `已转换：${rowsZh}，${columnsZh}。`,
        )
      : '';

  return (
    <section
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 className="shrink-0 text-[13px] font-medium text-ink">{t('Output', '输出')}</h2>
          <span className="rounded-full border border-line bg-raised px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            {outputLabel}
          </span>
          {result ? (
            <span className="font-mono text-[9px] text-faint">
              {`${formatNumber(result.rows)} × ${formatNumber(result.columns)}`}
            </span>
          ) : null}
        </div>
        <IconButton
          label={t('Copy output', '复制输出')}
          onClick={onCopy}
          disabled={!result}
          className="-mr-1"
        >
          <CopyIcon size={14} />
        </IconButton>
      </div>

      <div className="flex flex-1 flex-col" aria-live="polite">
        <p role="status" className="sr-only">
          {statusMessage}
        </p>

        {error ? (
          <div className="flex min-h-[280px] items-start gap-2.5 px-4 py-4 text-[11.5px] leading-relaxed text-danger sm:px-5">
            <AlertIcon size={14} className="mt-0.5 shrink-0" />
            <span>{t(error.en, error.zh)}</span>
          </div>
        ) : result ? (
          <>
            {result.warnings.length > 0 ? (
              <div className="mx-4 mt-4 space-y-1.5 rounded-xl border border-warn/25 bg-warn/5 px-3 py-2.5 sm:mx-5">
                {result.warnings.map((warning, index) => (
                  <p
                    key={`${index}-${warning.en}`}
                    className="flex items-start gap-1.5 text-[10px] leading-relaxed text-warn"
                  >
                    <AlertIcon size={11} className="mt-0.5 shrink-0" />
                    <span>{t(warning.en, warning.zh)}</span>
                  </p>
                ))}
              </div>
            ) : null}

            <textarea
              readOnly
              value={result.output}
              aria-label={
                mode === 'csv-to-json' ? t('JSON output', 'JSON 输出') : t('CSV output', 'CSV 输出')
              }
              spellCheck={false}
              className="mt-3 block min-h-[280px] w-full flex-1 resize-y border-0 bg-transparent px-4 pb-4 pt-1 font-mono text-[11.5px] leading-[1.7] text-ink outline-none sm:px-5 lg:min-h-[360px]"
            />
          </>
        ) : (
          <div className="flex min-h-[280px] flex-1 flex-col items-center justify-center gap-1.5 px-4 py-8 text-center lg:min-h-[360px]">
            <p className="text-[11px] text-faint">
              {t('Output appears here after you convert.', '转换后，结果显示在这里。')}
            </p>
            <p className="text-[10px] text-faint/80">
              {mode === 'csv-to-json'
                ? t('CSV is read locally in your browser.', 'CSV 会在浏览器本地解析。')
                : t('JSON is parsed locally in your browser.', 'JSON 会在浏览器本地解析。')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
