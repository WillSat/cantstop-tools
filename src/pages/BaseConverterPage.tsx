import { useMemo, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { BaseConverterField } from '../components/base-converter/BaseConverterField';
import { copyText } from '../lib/clipboard';
import { formatNumber } from '../lib/utils';
import { t } from '../lib/i18n';
import {
  canonicalizeInput,
  emptyBaseValues,
  formatAllBases,
  normalizeBaseInput,
  syncFromInput,
  type Base,
  type BaseParseError,
} from '../lib/baseConverter';

type Copy = readonly [english: string, chinese: string];

interface BaseMeta {
  base: Base;
  badge: string;
  name: Copy;
  digits: string;
  placeholder: string;
  copyLabel: Copy;
  copiedLabel: Copy;
  inputMode: 'numeric' | 'text';
}

const BASE_META: readonly BaseMeta[] = [
  {
    base: 2,
    badge: 'BIN',
    name: ['Binary', '二进制'],
    digits: '0 – 1',
    placeholder: '11111111',
    copyLabel: ['Copy binary value', '复制二进制数值'],
    copiedLabel: ['Copied binary value', '已复制二进制数值'],
    inputMode: 'numeric',
  },
  {
    base: 8,
    badge: 'OCT',
    name: ['Octal', '八进制'],
    digits: '0 – 7',
    placeholder: '377',
    copyLabel: ['Copy octal value', '复制八进制数值'],
    copiedLabel: ['Copied octal value', '已复制八进制数值'],
    inputMode: 'numeric',
  },
  {
    base: 10,
    badge: 'DEC',
    name: ['Decimal', '十进制'],
    digits: '0 – 9',
    placeholder: '255',
    copyLabel: ['Copy decimal value', '复制十进制数值'],
    copiedLabel: ['Copied decimal value', '已复制十进制数值'],
    inputMode: 'numeric',
  },
  {
    base: 16,
    badge: 'HEX',
    name: ['Hexadecimal', '十六进制'],
    digits: '0 – 9, A – F',
    placeholder: 'FF',
    copyLabel: ['Copy hexadecimal value', '复制十六进制数值'],
    copiedLabel: ['Copied hexadecimal value', '已复制十六进制数值'],
    inputMode: 'text',
  },
  {
    base: 24,
    badge: 'B24',
    name: ['Base 24', '二十四进制'],
    digits: '0 – 9, A = 10 … N = 23',
    placeholder: 'AF',
    copyLabel: ['Copy base-24 value', '复制二十四进制数值'],
    copiedLabel: ['Copied base-24 value', '已复制二十四进制数值'],
    inputMode: 'text',
  },
];

const EXAMPLE_VALUE = 123456789012345678901234567890n;
const INITIAL_VALUES = formatAllBases(255n);

function describeError(meta: BaseMeta, error: BaseParseError): string {
  const localizedName = t(meta.name[0], meta.name[1]);
  switch (error.code) {
    case 'invalid-char':
      return t(
        `“${error.char}” is not a valid ${localizedName.toLowerCase()} digit (position ${error.index}).`,
        `“${error.char}”不是有效的${localizedName}数字（第 ${error.index} 位）。`,
      );
    case 'sign':
      return t('Enter digits after the sign.', '请在正负号后输入数字。');
    case 'too-long':
      return t(
        `Number is too long (max ${formatNumber(error.max)} digits).`,
        `数字过长（最多 ${formatNumber(error.max)} 位）。`,
      );
    default:
      return t('This value is not valid.', '该数值不合法。');
  }
}

interface FieldError {
  base: Base;
  error: BaseParseError;
}

export function BaseConverterPage() {
  const toast = useToast();
  const [values, setValues] = useState<Record<Base, string>>(INITIAL_VALUES);
  const [fieldError, setFieldError] = useState<FieldError | null>(null);

  usePageMeta(
    t('Base Converter · Cantstop Tools', '进制转换 · Cantstop Tools'),
    t(
      'Convert integers exactly between binary, octal, decimal, hexadecimal and base 24 with native BigInt. Negative values and arbitrarily long numbers stay precise.',
      '使用原生 BigInt 在二进制、八进制、十进制、十六进制与二十四进制之间精确互转，支持负数与超长整数，无精度损失。',
    ),
  );

  const hasInput = useMemo(() => Object.values(values).some((value) => value.length > 0), [values]);

  const handleChange = (base: Base, raw: string) => {
    const next = syncFromInput(raw, base);
    if (next.kind === 'empty') {
      setValues(emptyBaseValues());
      setFieldError(null);
      return;
    }
    if (next.kind === 'invalid') {
      // Keep the other fields on the last valid value while the user fixes this one.
      setValues((previous) => ({ ...previous, [base]: normalizeBaseInput(raw).toUpperCase() }));
      setFieldError({ base, error: next.error });
      return;
    }
    setValues(next.values);
    setFieldError(null);
  };

  const handleBlur = (base: Base) => {
    const canonical = canonicalizeInput(values[base], base);
    if (canonical === null) return;
    setValues((previous) => ({ ...previous, [base]: canonical }));
  };

  const loadExample = () => {
    setValues(formatAllBases(EXAMPLE_VALUE));
    setFieldError(null);
  };

  const clear = () => {
    setValues(emptyBaseValues());
    setFieldError(null);
  };

  const copy = async (meta: BaseMeta) => {
    const value = values[meta.base];
    if (!value) return;
    const ok = await copyText(value);
    toast.push(
      ok
        ? t(meta.copiedLabel[0], meta.copiedLabel[1])
        : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Base Converter', '进制转换')} />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-baseline gap-2.5">
            <h2 className="shrink-0 text-[13px] font-medium text-ink">{t('Number bases', '数值进制')}</h2>
            <span className="hidden font-mono text-[9px] tracking-[0.06em] text-faint sm:inline">
              2 · 8 · 10 · 16 · 24
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={loadExample}
              className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[10.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              {t('Example', '示例')}
            </button>
            <button
              type="button"
              onClick={clear}
              disabled={!hasInput}
              className="inline-flex h-8 items-center px-2 text-[10.5px] text-muted transition-colors hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            >
              {t('Clear', '清空')}
            </button>
          </div>
        </div>

        <div className="divide-y divide-line">
          {BASE_META.map((meta) => {
            const error =
              fieldError && fieldError.base === meta.base
                ? describeError(meta, fieldError.error)
                : null;
            return (
              <BaseConverterField
                key={meta.base}
                base={meta.base}
                badge={meta.badge}
                name={t(meta.name[0], meta.name[1])}
                digits={meta.digits}
                value={values[meta.base]}
                error={error}
                placeholder={meta.placeholder}
                copyLabel={t(meta.copyLabel[0], meta.copyLabel[1])}
                inputMode={meta.inputMode}
                onChange={(raw) => handleChange(meta.base, raw)}
                onBlur={() => handleBlur(meta.base)}
                onCopy={() => void copy(meta)}
              />
            );
          })}
        </div>

        <div className="space-y-1.5 border-t border-line px-4 py-3.5 sm:px-5">
          <p className="text-[10px] leading-relaxed text-faint">
            {t(
              'Conversion uses native BigInt, so integers of any length stay exact. Negative values are supported.',
              '转换全程使用原生 BigInt，任意长度的整数都精确无损，并支持负数。',
            )}
          </p>
          <p className="text-[10px] leading-relaxed text-faint">
            {t(
              'Base 24 uses 0–9 then A–N, where A = 10 and N = 23. Lowercase input is accepted.',
              '二十四进制使用 0–9 与 A–N，A 表示 10、N 表示 23，接受小写输入。',
            )}
          </p>
        </div>
      </section>

      <ToolGuide id="baseConverter" />
    </div>
  );
}
