import { cn, formatNumber } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { AlertIcon } from '../icons';
import { MAX_INPUT_CHARS, type CsvJsonMode } from '../../lib/csvJson';

interface CsvJsonInputProps {
  mode: CsvJsonMode;
  value: string;
  tooLarge: boolean;
  className?: string;
  onChange: (value: string) => void;
  onExample: () => void;
}

export function CsvJsonInput({
  mode,
  value,
  tooLarge,
  className,
  onChange,
  onExample,
}: CsvJsonInputProps) {
  const isCsv = mode === 'csv-to-json';
  const characterLabel =
    value.length === 1
      ? t('1 character', '1 字符')
      : t(`${formatNumber(value.length)} characters`, `${formatNumber(value.length)} 字符`);

  return (
    <section
      className={cn(
        'flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h2 className="shrink-0 text-[13px] font-medium text-ink">
            {isCsv ? t('CSV input', 'CSV 输入') : t('JSON input', 'JSON 输入')}
          </h2>
          <span className="rounded-full border border-line bg-raised px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            {isCsv ? 'CSV' : 'JSON'}
          </span>
        </div>
        <button
          type="button"
          onClick={onExample}
          className="inline-flex h-8 shrink-0 items-center rounded-full border border-line px-3 text-[10.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
        >
          {t('Load example', '载入示例')}
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <p className="text-[10px] leading-relaxed text-faint">
          {isCsv
            ? t(
                'Paste delimited text. Quoted commas, quotes and line breaks are handled.',
                '粘贴表格文本，支持引号包裹的逗号、引号与换行。',
              )
            : t(
                'Paste a JSON array of objects or an array of arrays.',
                '粘贴由对象或数组组成的 JSON 数组。',
              )}
        </p>

        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={isCsv ? t('CSV input text', 'CSV 输入内容') : t('JSON input text', 'JSON 输入内容')}
          aria-invalid={tooLarge || undefined}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          placeholder={isCsv ? t('Paste CSV here…', '在此粘贴 CSV…') : t('Paste JSON here…', '在此粘贴 JSON…')}
          className="mt-3 min-h-[280px] w-full flex-1 resize-y rounded-xl border border-line bg-sunken/25 p-3 font-mono text-[11.5px] leading-[1.75] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60 focus:bg-surface lg:min-h-[360px]"
        />

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-[9px] text-faint">
          <span className={tooLarge ? 'text-danger' : undefined}>{characterLabel}</span>
          <span>
            {t(
              `Limit ${formatNumber(MAX_INPUT_CHARS)} characters`,
              `上限 ${formatNumber(MAX_INPUT_CHARS)} 字符`,
            )}
          </span>
        </div>

        {tooLarge ? (
          <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-relaxed text-danger">
            <AlertIcon size={11} className="mt-0.5 shrink-0" />
            {t(
              'This text is over the limit. Shorten it before converting.',
              '内容超过长度上限，请缩短后再转换。',
            )}
          </p>
        ) : null}
      </div>
    </section>
  );
}
