import { useCallback, useEffect, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { CsvJsonInput } from '../components/csv-json/CsvJsonInput';
import { CsvJsonControls } from '../components/csv-json/CsvJsonControls';
import { CsvJsonOutput } from '../components/csv-json/CsvJsonOutput';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import {
  DEFAULT_CSV_JSON_OPTIONS,
  MAX_INPUT_CHARS,
  convertCsvJson,
  oppositeCsvJsonMode,
  type ConversionResult,
  type CsvJsonMode,
  type CsvJsonOptions,
  type LocalizedMessage,
} from '../lib/csvJson';

const EXAMPLES: Record<CsvJsonMode, string> = {
  'csv-to-json': [
    'name,role,notes',
    '"Ada Lovelace","Analyst","Wrote the first algorithm"',
    '"Grace Hopper","Rear Admiral","Coined ""debugging"""',
    'Alan Turing,Mathematician,"Turing machine',
    'Bletchley Park"',
  ].join('\n'),
  'json-to-csv': JSON.stringify(
    [
      { name: 'Ada Lovelace', born: 1815, fields: ['math', 'logic'] },
      { name: 'Grace Hopper', born: 1906 },
      { name: 'Alan Turing', born: 1912, fields: ['computer science'], award: { year: 1936 } },
    ],
    null,
    2,
  ),
};

export function CsvJsonPage() {
  const toast = useToast();
  const [mode, setMode] = useState<CsvJsonMode>('csv-to-json');
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<CsvJsonOptions>(DEFAULT_CSV_JSON_OPTIONS);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<LocalizedMessage | null>(null);

  usePageMeta(
    t('CSV ↔ JSON · Cantstop Tools', 'CSV / JSON 转换 · Cantstop Tools'),
    t(
      'Convert CSV to JSON and JSON back to clean RFC 4180 CSV in the browser. Quoted commas, quotes and line breaks are handled locally, with no uploads.',
      '在浏览器本地把 CSV 转为 JSON，或把 JSON 转回规范的 RFC 4180 CSV；支持带引号的逗号、引号与换行，无需上传。',
    ),
  );

  const tooLarge = input.length > MAX_INPUT_CHARS;
  const canConvert = input.trim().length > 0 && !tooLarge;
  const canClear = input.length > 0 || result !== null || error !== null;
  const canSwap = result !== null;

  const runConversion = useCallback(
    (rawInput: string, nextMode: CsvJsonMode, nextOptions: CsvJsonOptions) => {
      const outcome = convertCsvJson(rawInput, nextMode, nextOptions);
      if (outcome.ok) {
        setResult(outcome.result);
        setError(null);
      } else {
        setResult(null);
        setError(outcome.error);
      }
    },
    [],
  );

  const convert = useCallback(() => {
    if (!canConvert) return;
    runConversion(input, mode, options);
  }, [canConvert, input, mode, options, runConversion]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        if (!canConvert) return;
        event.preventDefault();
        convert();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canConvert, convert]);

  const handleInputChange = (value: string) => {
    setInput(value);
    setResult(null);
    setError(null);
  };

  const handleModeChange = (nextMode: CsvJsonMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setResult(null);
    setError(null);
  };

  const handleOptionsChange = (patch: Partial<CsvJsonOptions>) => {
    setOptions((current) => ({ ...current, ...patch }));
    setResult(null);
    setError(null);
  };

  const loadExample = () => {
    const example = EXAMPLES[mode];
    setInput(example);
    setResult(null);
    setError(null);
    runConversion(example, mode, options);
  };

  const swap = () => {
    if (!result) return;
    const nextMode = oppositeCsvJsonMode(mode);
    const nextInput = result.output;
    const nextOptions: CsvJsonOptions =
      nextMode === 'csv-to-json'
        ? { header: result.headerRow, delimiter: 'auto' }
        : options;
    setMode(nextMode);
    setInput(nextInput);
    setOptions(nextOptions);
    setResult(null);
    setError(null);
    runConversion(nextInput, nextMode, nextOptions);
  };

  const clear = () => {
    setInput('');
    setResult(null);
    setError(null);
  };

  const copyOutput = async () => {
    if (!result) return;
    const ok = await copyText(result.output);
    toast.push(
      ok
        ? t('Output copied', '已复制输出')
        : t('Copy failed. Select the output manually.', '复制失败，请手动选择输出内容'),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('CSV ↔ JSON', 'CSV / JSON 转换')} />

      <p className="mt-4 max-w-[620px] text-[11px] leading-relaxed text-muted sm:text-[11.5px]">
        {t(
          'Parse and generate RFC 4180 CSV with Papa Parse. Everything runs in this tab.',
          '使用 Papa Parse 解析与生成 RFC 4180 CSV，全部在本标签页本地完成。',
        )}
      </p>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_300px]">
        <CsvJsonInput
          className="lg:col-start-1 lg:row-start-1"
          mode={mode}
          value={input}
          tooLarge={tooLarge}
          onChange={handleInputChange}
          onExample={loadExample}
        />

        <aside className="min-w-0 lg:sticky lg:top-24 lg:col-start-3 lg:row-start-1">
          <CsvJsonControls
            mode={mode}
            options={options}
            canConvert={canConvert}
            canSwap={canSwap}
            canClear={canClear}
            onModeChange={handleModeChange}
            onOptionsChange={handleOptionsChange}
            onConvert={convert}
            onSwap={swap}
            onClear={clear}
          />
        </aside>

        <CsvJsonOutput
          className="lg:col-start-2 lg:row-start-1"
          mode={mode}
          result={result}
          error={error}
          onCopy={() => void copyOutput()}
        />
      </div>
    </div>
  );
}
