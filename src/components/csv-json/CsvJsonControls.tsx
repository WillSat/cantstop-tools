import { cn, formatNumber } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { Button } from '../ui/Button';
import { MAX_INPUT_CHARS, MAX_ROWS, type CsvDelimiter, type CsvJsonMode, type CsvJsonOptions } from '../../lib/csvJson';

const DELIMITERS: Array<{ value: CsvDelimiter; label: readonly [string, string] }> = [
  { value: 'auto', label: ['Auto-detect', '自动检测'] },
  { value: ',', label: ['Comma ,', '逗号 ,'] },
  { value: ';', label: ['Semicolon ;', '分号 ;'] },
  { value: '\t', label: ['Tab', '制表符'] },
  { value: '|', label: ['Pipe |', '竖线 |'] },
];

interface CsvJsonControlsProps {
  mode: CsvJsonMode;
  options: CsvJsonOptions;
  canConvert: boolean;
  canSwap: boolean;
  canClear: boolean;
  className?: string;
  onModeChange: (mode: CsvJsonMode) => void;
  onOptionsChange: (patch: Partial<CsvJsonOptions>) => void;
  onConvert: () => void;
  onSwap: () => void;
  onClear: () => void;
}

export function CsvJsonControls({
  mode,
  options,
  canConvert,
  canSwap,
  canClear,
  className,
  onModeChange,
  onOptionsChange,
  onConvert,
  onSwap,
  onClear,
}: CsvJsonControlsProps) {
  const isCsvToJson = mode === 'csv-to-json';

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="border-b border-line px-5 py-3.5">
        <h2 className="text-[13px] font-medium text-ink">{t('Conversion', '转换')}</h2>
      </div>

      <div className="space-y-4 px-5 py-4">
        <div>
          <span className="mono-label">{t('Direction', '方向')}</span>
          <div
            className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1"
            role="group"
            aria-label={t('Conversion direction', '转换方向')}
          >
            {(
              [
                { value: 'csv-to-json', label: 'CSV → JSON' },
                { value: 'json-to-csv', label: 'JSON → CSV' },
              ] as const
            ).map((item) => {
              const active = item.value === mode;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModeChange(item.value)}
                  className={cn(
                    'h-9 rounded-lg font-mono text-[10.5px] tracking-[0.01em] transition-colors',
                    active
                      ? 'bg-surface font-medium text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {isCsvToJson ? (
          <>
            <div>
              <button
                type="button"
                role="switch"
                aria-checked={options.header}
                onClick={() => onOptionsChange({ header: !options.header })}
                className="flex min-h-9 w-full items-center justify-between gap-3 rounded-lg text-left text-[11.5px] text-ink"
              >
                <span>{t('First row is a header', '首行作为表头')}</span>
                <span
                  className={cn(
                    'relative h-4 w-7 shrink-0 rounded-full transition-colors',
                    options.header ? 'bg-accent/70' : 'bg-line-strong/50',
                  )}
                  aria-hidden="true"
                >
                  <span
                    className={cn(
                      'absolute left-0.5 top-0.5 size-3 rounded-full bg-white shadow-sm transition-transform',
                      options.header ? 'translate-x-3' : 'translate-x-0',
                    )}
                  />
                </span>
              </button>
              <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
                {options.header
                  ? t(
                      'Field names come from the first row; each row becomes an object.',
                      '字段名取自首行，每行输出为一个对象。',
                    )
                  : t('Every row becomes an array of cells.', '每行输出为单元格数组。')}
              </p>
            </div>

            <label className="block">
              <span className="mono-label">{t('Delimiter', '分隔符')}</span>
              <select
                value={options.delimiter}
                onChange={(event) =>
                  onOptionsChange({ delimiter: event.target.value as CsvDelimiter })
                }
                className="mt-1.5 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-[11.5px] text-ink outline-none transition-colors focus:border-accent/60"
              >
                {DELIMITERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.label[0], item.label[1])}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <p className="rounded-xl bg-sunken/50 px-3 py-2.5 text-[10px] leading-relaxed text-muted">
            {t(
              'Object arrays become a header row; missing keys become empty cells. Nested objects and arrays are written as JSON.',
              '对象数组会生成表头，缺失的字段留空；嵌套对象与数组会序列化为 JSON。',
            )}
          </p>
        )}
      </div>

      <div className="border-t border-line px-5 py-4">
        <Button
          size="lg"
          className="w-full"
          onClick={onConvert}
          disabled={!canConvert}
          title={t('Shortcut: ⌘ / Ctrl + Enter', '快捷键：⌘ / Ctrl + Enter')}
          aria-keyshortcuts="Meta+Enter Control+Enter"
        >
          {isCsvToJson ? t('Convert to JSON', '转换为 JSON') : t('Convert to CSV', '转换为 CSV')}
        </Button>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onSwap}
            disabled={!canSwap}
            title={
              canSwap
                ? t(
                    'Use the output as input and convert the other way',
                    '将输出作为输入，并反向转换',
                  )
                : t('Convert once before swapping', '转换一次后即可互换')
            }
          >
            {t('Swap', '互换')}
          </Button>
          <Button variant="ghost" size="sm" onClick={onClear} disabled={!canClear}>
            {t('Clear', '清空')}
          </Button>
        </div>

        <p className="mt-3 font-mono text-[8.5px] leading-relaxed text-faint">
          {t(
            `Limits: ${formatNumber(MAX_INPUT_CHARS)} characters, ${formatNumber(MAX_ROWS)} rows`,
            `上限：${formatNumber(MAX_INPUT_CHARS)} 字符、${formatNumber(MAX_ROWS)} 行`,
          )}
        </p>
      </div>
    </section>
  );
}
