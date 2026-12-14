import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { useToast } from '../ui/Toast';
import { AlertIcon, CopyIcon, DownloadIcon, SwapIcon, UploadIcon } from '../icons';
import { copyText } from '../../lib/clipboard';
import {
  DEFAULT_CSV_OPTIONS,
  FORMAT_LABELS,
  MAX_INPUT_CHARS,
  convertData,
  detectFormatFromFileName,
  formatExtension,
  formatMime,
  type ConversionStats,
  type CsvOptions,
  type DataFormat,
  type DataMessage,
} from '../../lib/dataFormats';
import { t } from '../../lib/i18n';
import { cn, formatNumber } from '../../lib/utils';

const FORMATS: DataFormat[] = ['csv', 'json', 'yaml', 'properties'];

const DELIMITERS: Array<{ value: CsvOptions['delimiter']; en: string; zh: string }> = [
  { value: 'auto', en: 'Auto-detect', zh: '自动检测' },
  { value: ',', en: 'Comma ,', zh: '逗号 ,' },
  { value: ';', en: 'Semicolon ;', zh: '分号 ;' },
  { value: '\t', en: 'Tab', zh: '制表符' },
  { value: '|', en: 'Pipe |', zh: '竖线 |' },
];

function formatLabel(format: DataFormat): string {
  return FORMAT_LABELS[format];
}

function placeholderFor(format: DataFormat): string {
  if (format === 'csv') return 'name,role\nAda,analyst';
  if (format === 'yaml') return 'name: example\nroles:\n  - admin';
  if (format === 'json') return '{\n  "name": "example"\n}';
  return 'name=example';
}

export function DataConverter() {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [from, setFrom] = useState<DataFormat>('yaml');
  const [to, setTo] = useState<DataFormat>('json');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState<DataMessage | null>(null);
  const [warnings, setWarnings] = useState<DataMessage[]>([]);
  const [stats, setStats] = useState<ConversionStats | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvOptions, setCsvOptions] = useState<CsvOptions>(DEFAULT_CSV_OPTIONS);

  const tooLarge = input.length > MAX_INPUT_CHARS;
  const canConvert = input.trim().length > 0 && !tooLarge;
  const canSwap = output.length > 0;

  const convertHelp = tooLarge
    ? t(
        `Input is too long (max ${formatNumber(MAX_INPUT_CHARS)} characters).`,
        `输入内容过长（最多 ${formatNumber(MAX_INPUT_CHARS)} 个字符）。`,
      )
    : !input.trim()
      ? t('Paste text or upload a file to enable Convert.', '粘贴文本或上传文件后可转换。')
      : null;

  const clearResult = () => {
    setOutput('');
    setError(null);
    setWarnings([]);
    setStats(null);
  };

  const convert = (
    source = input,
    sourceFormat = from,
    targetFormat = to,
    options = csvOptions,
  ) => {
    if (!source.trim()) return;
    const outcome = convertData(source, sourceFormat, targetFormat, options);
    if (outcome.ok) {
      setOutput(outcome.output);
      setStats(outcome.stats);
      setWarnings(outcome.warnings);
      setError(null);
    } else {
      setOutput('');
      setStats(null);
      setWarnings([]);
      setError(outcome.error);
    }
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    setFileName(null);
    clearResult();
  };

  const handleFromChange = (value: DataFormat) => {
    setFrom(value);
    clearResult();
  };

  const handleToChange = (value: DataFormat) => {
    setTo(value);
    clearResult();
  };

  const updateCsvOptions = (patch: Partial<CsvOptions>) => {
    setCsvOptions((current) => ({ ...current, ...patch }));
    clearResult();
  };

  const swap = () => {
    if (!canSwap) return;

    const nextFrom = to;
    const nextTo = from;
    const text = output;
    const nextOptions =
      nextFrom === 'csv' && stats?.headerRow !== undefined
        ? { ...csvOptions, header: stats.headerRow }
        : csvOptions;

    setCsvOptions(nextOptions);
    setInput(text);
    setFrom(nextFrom);
    setTo(nextTo);
    setFileName(null);

    const outcome = convertData(text, nextFrom, nextTo, nextOptions);
    if (outcome.ok) {
      setOutput(outcome.output);
      setStats(outcome.stats);
      setWarnings(outcome.warnings);
      setError(null);
    } else {
      setOutput('');
      setStats(null);
      setWarnings([]);
      setError(outcome.error);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_INPUT_CHARS) {
      setError({
        en: `File is too large (max ${MAX_INPUT_CHARS.toLocaleString('en-US')} characters).`,
        zh: `文件过大（最多 ${MAX_INPUT_CHARS.toLocaleString('zh-CN')} 个字符）。`,
      });
      return;
    }

    try {
      const text = await file.text();
      if (text.length > MAX_INPUT_CHARS) {
        setError({
          en: `File is too large (max ${MAX_INPUT_CHARS.toLocaleString('en-US')} characters).`,
          zh: `文件过大（最多 ${MAX_INPUT_CHARS.toLocaleString('zh-CN')} 个字符）。`,
        });
        return;
      }
      const detected = detectFormatFromFileName(file.name) ?? from;
      // Uploading a file into the same format would not convert anything.
      const nextTo = detected === to ? (detected === 'json' ? 'yaml' : 'json') : to;
      setInput(text);
      setFileName(file.name);
      setFrom(detected);
      setTo(nextTo);
      const outcome = convertData(text, detected, nextTo, csvOptions);
      if (outcome.ok) {
        setOutput(outcome.output);
        setStats(outcome.stats);
        setWarnings(outcome.warnings);
        setError(null);
      } else {
        setOutput('');
        setStats(null);
        setWarnings([]);
        setError(outcome.error);
      }
    } catch {
      setError({
        en: 'Could not read that file.',
        zh: '无法读取该文件。',
      });
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    const copied = await copyText(output);
    toast.push(
      copied ? t('Copied to clipboard', '已复制到剪贴板') : t('Copy failed', '复制失败'),
      copied ? 'success' : 'error',
    );
  };

  const handleDownload = () => {
    if (!output) return;
    const base = fileName ? fileName.replace(/\.[^.]+$/, '') : 'converted';
    const blob = new Blob([output], { type: formatMime(to) });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${base || 'converted'}.${formatExtension(to)}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      if (canConvert) convert();
    }
  };

  const outputStats =
    stats && to === 'csv' && stats.rows !== undefined && stats.columns !== undefined
      ? t(
          `${formatNumber(stats.rows)} rows × ${formatNumber(stats.columns)} columns`,
          `${formatNumber(stats.rows)} 行 × ${formatNumber(stats.columns)} 列`,
        )
      : stats
        ? t(`${formatNumber(stats.lines)} lines`, `${formatNumber(stats.lines)} 行`)
        : null;

  const outputSummary = output
    ? t(`${formatNumber(output.length)} characters`, `${formatNumber(output.length)} 个字符`)
    : t('Convert to enable copy and download.', '转换后可复制或下载。');

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      {/*
        Visual order is set per breakpoint without duplicating controls:
        mobile: format → CSV options → input → actions → messages → output
        desktop: format → actions → CSV options → messages → input | output
      */}
      <div className="flex flex-col lg:grid lg:grid-cols-2">
        <div className="order-1 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5 lg:col-span-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
            <label htmlFor="data-from" className="sr-only">
              {t('Input format', '输入格式')}
            </label>
            <select
              id="data-from"
              value={from}
              onChange={(event) => handleFromChange(event.target.value as DataFormat)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-1.5 font-mono text-[11.5px] text-ink outline-none transition-colors focus:border-accent/60 sm:flex-none sm:px-2.5 sm:text-[12px]"
            >
              {FORMATS.map((format) => (
                <option key={format} value={format}>
                  {formatLabel(format)}
                </option>
              ))}
            </select>

            <IconButton
              label={t('Swap formats', '交换格式')}
              size="sm"
              onClick={swap}
              disabled={!canSwap}
              aria-describedby={!canSwap ? 'data-swap-help' : undefined}
            >
              <SwapIcon size={16} />
            </IconButton>

            <label htmlFor="data-to" className="sr-only">
              {t('Output format', '输出格式')}
            </label>
            <select
              id="data-to"
              value={to}
              onChange={(event) => handleToChange(event.target.value as DataFormat)}
              className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-1.5 font-mono text-[11.5px] text-ink outline-none transition-colors focus:border-accent/60 sm:flex-none sm:px-2.5 sm:text-[12px]"
            >
              {FORMATS.map((format) => (
                <option key={format} value={format}>
                  {formatLabel(format)}
                </option>
              ))}
            </select>
          </div>

          {!canSwap ? (
            <span
              id="data-swap-help"
              className="w-full text-[11px] text-faint sm:ml-auto sm:w-auto"
            >
              {t('Swap after converting.', '转换后可交换格式。')}
            </span>
          ) : null}
        </div>

        {from === 'csv' ? (
          <div className="order-2 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-sunken/20 px-4 py-2.5 sm:px-5 lg:order-3 lg:col-span-2">
            <label className="flex min-h-9 items-center gap-2 text-[12px] text-muted">
              <span>{t('Delimiter', '分隔符')}</span>
              <select
                value={csvOptions.delimiter}
                onChange={(event) =>
                  updateCsvOptions({ delimiter: event.target.value as CsvOptions['delimiter'] })
                }
                className="h-9 rounded-lg border border-line bg-surface px-2 font-mono text-[11.5px] text-ink outline-none transition-colors focus:border-accent/60"
              >
                {DELIMITERS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.en, item.zh)}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              role="switch"
              aria-checked={csvOptions.header}
              onClick={() => updateCsvOptions({ header: !csvOptions.header })}
              className="flex min-h-9 items-center gap-2 rounded-full text-[12px] text-muted transition-colors hover:text-ink"
            >
              <span>{t('First row is header', '首行作为表头')}</span>
              <span
                className={cn(
                  'relative h-5 w-9 shrink-0 rounded-full transition-colors',
                  csvOptions.header ? 'bg-accent/70' : 'bg-line-strong/50',
                )}
                aria-hidden="true"
              >
                <span
                  className={cn(
                    'absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform',
                    csvOptions.header ? 'translate-x-4' : 'translate-x-0',
                  )}
                />
              </span>
            </button>

            <span className="text-[10.5px] text-faint">
              {t('Applied when reading CSV.', '仅在读取 CSV 时生效。')}
            </span>
          </div>
        ) : null}

        <div className="order-3 flex min-w-0 flex-col border-b border-line lg:order-5 lg:border-b-0 lg:border-r">
          <div className="flex h-12 items-center justify-between gap-3 border-b border-line px-4 sm:px-5">
            <span className="mono-label">{t('Input', '输入')}</span>
            <span className="truncate font-mono text-[10.5px] text-faint">
              {fileName ?? formatLabel(from)}
            </span>
          </div>
          <textarea
            value={input}
            onChange={(event) => handleInputChange(event.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label={t('Input text', '输入文本')}
            aria-invalid={error ? true : undefined}
            aria-describedby={convertHelp ? 'data-convert-help' : error ? 'data-error' : undefined}
            placeholder={placeholderFor(from)}
            className="block min-h-[200px] w-full flex-1 resize-none border-0 bg-transparent px-4 py-3 font-mono text-[12px] leading-[1.7] text-ink outline-none placeholder:text-faint sm:min-h-[280px] sm:px-5 lg:min-h-[360px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-line px-4 py-2 text-[10.5px] text-faint sm:px-5">
            <span className="min-w-0">
              {t(
                'Paste text or upload a file · Ctrl/⌘ + Enter to convert',
                '粘贴文本或上传文件 · Ctrl/⌘ + Enter 转换',
              )}
            </span>
            <span className={cn('shrink-0 font-mono', tooLarge && 'text-danger')}>
              {formatNumber(input.length)} / {formatNumber(MAX_INPUT_CHARS)}
            </span>
          </div>
        </div>

        <div className="order-4 flex flex-wrap items-center gap-2 border-b border-line bg-sunken/15 px-4 py-3 sm:px-5 lg:order-2 lg:col-span-2 lg:justify-end">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json,.yaml,.yml,.properties,.props,.txt,text/plain,application/json,text/csv"
              onChange={handleFile}
              className="sr-only"
              tabIndex={-1}
            />
            <Button
              variant="secondary"
              size="sm"
              icon={<UploadIcon size={14} />}
              onClick={() => fileRef.current?.click()}
              className="flex-1 sm:flex-none"
            >
              {t('Upload file', '上传文件')}
            </Button>
            <Button
              size="sm"
              onClick={() => convert()}
              disabled={!canConvert}
              aria-describedby={convertHelp ? 'data-convert-help' : undefined}
              className="flex-1 sm:flex-none"
            >
              {t('Convert', '转换')}
            </Button>
          </div>
          {convertHelp ? (
            <p
              id="data-convert-help"
              className="w-full text-[11px] leading-relaxed text-muted lg:text-right"
            >
              {convertHelp}
            </p>
          ) : null}
        </div>

        {error || warnings.length > 0 ? (
          <div className="order-5 border-b border-line lg:order-4 lg:col-span-2">
            {error ? (
              <div
                id="data-error"
                role="alert"
                className="flex items-start gap-2 bg-danger/5 px-4 py-2.5 text-[11.5px] leading-relaxed text-danger sm:px-5"
              >
                <AlertIcon size={13} className="mt-0.5 shrink-0" />
                <span>{t(error.en, error.zh)}</span>
              </div>
            ) : null}
            {warnings.length > 0 ? (
              <div role="status" className="bg-warn/5 px-4 py-2.5 sm:px-5">
                <ul className="space-y-1">
                  {warnings.map((warning, index) => (
                    <li
                      key={`${index}-${warning.en}`}
                      className="flex items-start gap-2 text-[11px] leading-relaxed text-warn"
                    >
                      <AlertIcon size={12} className="mt-0.5 shrink-0" />
                      <span>{t(warning.en, warning.zh)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="order-6 flex min-w-0 flex-col">
          <div className="flex h-12 items-center justify-between gap-3 border-b border-line px-4 sm:px-5">
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="mono-label">{t('Output', '输出')}</span>
              <span className="truncate font-mono text-[10.5px] text-faint">{formatLabel(to)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <IconButton
                label={t('Copy output', '复制输出')}
                size="sm"
                onClick={() => void handleCopy()}
                disabled={!output}
                aria-describedby={!output ? 'data-output-help' : undefined}
              >
                <CopyIcon size={14} />
              </IconButton>
              <IconButton
                label={t('Download output', '下载输出')}
                size="sm"
                onClick={handleDownload}
                disabled={!output}
                aria-describedby={!output ? 'data-output-help' : undefined}
              >
                <DownloadIcon size={14} />
              </IconButton>
            </div>
          </div>
          <textarea
            readOnly
            value={output}
            spellCheck={false}
            aria-label={t('Converted output', '转换结果')}
            placeholder={t('Converted output appears here.', '转换结果显示在这里。')}
            className="block min-h-[200px] w-full flex-1 resize-none border-0 bg-transparent px-4 py-3 font-mono text-[12px] leading-[1.7] text-ink outline-none placeholder:text-faint sm:min-h-[280px] sm:px-5 lg:min-h-[360px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-line px-4 py-2 text-[10.5px] text-faint sm:px-5">
            <span id="data-output-help" className="min-w-0" aria-live="polite">
              {outputSummary}
            </span>
            {outputStats ? <span className="shrink-0 font-mono">{outputStats}</span> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
