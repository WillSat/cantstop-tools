import { useMemo, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { SymbolGrid, type SymbolGridSize } from '../components/symbols/SymbolGrid';
import { CopyIcon } from '../components/icons';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import {
  SYMBOL_CATEGORIES,
  categoryLabel,
  categoryNote,
  copyAllText,
  symbolAriaLabel,
} from '../lib/symbols';

const copyFailedMessage = () =>
  t('Copy failed. Please select it manually.', '复制失败，请手动选择');

export function SymbolsPage() {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(SYMBOL_CATEGORIES[0].id);
  const [symbolSize, setSymbolSize] = useState<SymbolGridSize>('small');
  const [showGuides, setShowGuides] = useState(false);

  usePageMeta(
    t('Special Symbols · Cantstop Tools', '特殊符号 · Cantstop Tools'),
    t(
      'A browser-native Unicode symbol reference: punctuation, math, arrows, shapes, currency, letters, music, emoji and more. Click any symbol to copy it.',
      '浏览器本地特殊符号分类浏览：标点、数学、箭头、图形、货币、字母、音乐、表情等 Unicode 符号，点击即可复制。',
    ),
  );

  const selected = useMemo(
    () => SYMBOL_CATEGORIES.find((category) => category.id === selectedId) ?? SYMBOL_CATEGORIES[0],
    [selectedId],
  );

  const note = categoryNote(selected);

  const copySymbol = async (symbol: string, categoryId: string) => {
    const ok = await copyText(symbol);
    const label = symbolAriaLabel(categoryId, symbol);
    toast.push(
      ok ? t(`Copied ${label}`, `已复制 ${label}`) : copyFailedMessage(),
      ok ? 'success' : 'error',
    );
  };

  const copyCategory = async () => {
    const ok = await copyText(copyAllText(selected));
    const count = selected.symbols.length.toLocaleString();
    toast.push(
      ok
        ? t(
            `${count} ${selected.symbols.length === 1 ? 'symbol' : 'symbols'} copied`,
            `已复制 ${count} 个符号`,
          )
        : copyFailedMessage(),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Special Symbols', '特殊符号')} />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="border-b border-line p-4 sm:p-5">
          <div
            className="flex flex-wrap gap-1.5"
            role="group"
            aria-label={t('Symbol categories', '符号分类')}
          >
            {SYMBOL_CATEGORIES.map((category) => {
              const active = category.id === selected.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedId(category.id)}
                  className={`h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[11.5px] transition-colors ${
                    active
                      ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                      : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {categoryLabel(category)}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showGuides}
                aria-label={t('Show character guides', '显示字符参考线')}
                onClick={() => setShowGuides((visible) => !visible)}
                className="flex min-h-9 items-center gap-2 text-[11px] text-muted transition-colors hover:text-ink"
              >
                <span
                  className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                    showGuides ? 'bg-accent/70' : 'bg-line-strong/50'
                  }`}
                  aria-hidden="true"
                >
                  <span
                    className={`absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform ${
                      showGuides ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
                {t('Character guides', '字符参考线')}
              </button>

              {showGuides ? (
                <div
                  className="flex flex-wrap items-center gap-3 text-[10.5px] text-muted"
                  aria-hidden="true"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-warn/70" />
                    {t('Cap height', '大写线')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-accent/60" />
                    {t('x-height', 'x 字高')}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-ink/30" />
                    {t('Baseline', '基线')}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10.5px] text-faint">{t('Size', '显示')}</span>
              <div
                className="flex gap-0.5 rounded-md bg-sunken p-0.5"
                role="group"
                aria-label={t('Symbol size', '符号显示大小')}
              >
                {(
                  [
                    { id: 'small', label: t('Small', '小') },
                    { id: 'large', label: t('Large', '大') },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={symbolSize === item.id}
                    onClick={() => setSymbolSize(item.id)}
                    className={`h-9 min-w-9 rounded-md px-2.5 text-[11px] transition-colors ${
                      symbolSize === item.id
                        ? 'bg-surface font-medium text-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                    title={
                      item.id === 'small' ? t('Small size', '小模式') : t('Large size', '大模式')
                    }
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <h2 className="text-[14px] font-medium text-ink">{categoryLabel(selected)}</h2>
                <span className="font-mono text-[10.5px] text-faint">
                  {t(
                    `${selected.symbols.length.toLocaleString()} ${
                      selected.symbols.length === 1 ? 'symbol' : 'symbols'
                    }`,
                    `${selected.symbols.length.toLocaleString()} 个`,
                  )}
                </span>
              </div>
              {note ? (
                <p className="mt-1.5 max-w-[720px] text-[10.5px] leading-relaxed text-faint">
                  {note}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => void copyCategory()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <CopyIcon size={13} />
              {t('Copy all', '复制本类')}
            </button>
          </div>
          <div className="mt-4">
            <SymbolGrid
              categoryId={selected.id}
              symbols={selected.symbols}
              size={symbolSize}
              showGuides={showGuides}
              onCopy={(symbol) => void copySymbol(symbol, selected.id)}
            />
          </div>
        </div>
      </section>

      <ToolGuide id="symbols" />
    </div>
  );
}
