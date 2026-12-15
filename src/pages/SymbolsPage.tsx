import { useMemo, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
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
  displaySymbol,
  findSymbols,
  symbolCodePoints,
  symbolAriaLabel,
} from '../lib/symbols';

const copyFailedMessage = () =>
  t('Copy failed. Please select it manually.', '复制失败，请手动选择');

export function SymbolsPage() {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(SYMBOL_CATEGORIES[0].id);
  const [query, setQuery] = useState('');
  const [inspected, setInspected] = useState('');
  const chooseCategory = (id: string) => {
    setSelectedId(id);
    setQuery('');
    setInspected('');
  };
  const [symbolSize, setSymbolSize] = useState<SymbolGridSize>('small');
  const [showGuides, setShowGuides] = useState(false);

  usePageMeta(
    t('Special Symbols · Cantstop Tools', '特殊符号 · Cantstop Tools'),
    t(
      'A browser-native Unicode symbol reference: punctuation, math, arrows, shapes, currency, letters, music, emoji and more. Click any symbol to copy it.',
      '浏览器本地特殊符号分类浏览：标点、数学、箭头、图形、货币、字母、音乐、表情等 Unicode 符号，点击即可复制。',
    ),
  );

  const category = useMemo(
    () => SYMBOL_CATEGORIES.find((category) => category.id === selectedId) ?? SYMBOL_CATEGORIES[0],
    [selectedId],
  );

  const searching = Boolean(query.trim());
  const selected = useMemo(
    () =>
      searching
        ? { id: 'search', name: '搜索结果', nameEn: 'Search results', symbols: findSymbols(query) }
        : category,
    [searching, query, category],
  );
  const current = selected.symbols.includes(inspected) ? inspected : selected.symbols[0];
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
    <div className="container-page tool-page">
      <h1 className="tool-title">{t('Special Symbols', '特殊符号')}</h1>

      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap gap-2">
            <select
              className="h-11 w-full min-w-0 max-w-full rounded-xl border border-line bg-surface px-2 text-sm sm:hidden"
              aria-label={t('Symbol categories', '符号分类')}
              value={selected.id}
              onChange={(event) => chooseCategory(event.target.value)}
            >
              {searching && (
                <option disabled value="search">
                  {t('Search results', '搜索结果')}
                </option>
              )}
              {SYMBOL_CATEGORIES.map((group) => (
                <option key={group.id} value={group.id}>
                  {categoryLabel(group)}
                </option>
              ))}
            </select>
            <input
              type="search"
              className="h-11 min-w-0 flex-1 basis-40 rounded-xl border border-line bg-surface px-3 text-base sm:max-w-md sm:text-sm"
              aria-label={t('Search symbols', '搜索符号')}
              placeholder={t('Symbol or U+2197', '符号、分类或 U+2197')}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setInspected('');
              }}
            />
          </div>
          <div
            className="hidden flex-wrap gap-1.5 sm:flex"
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
                  onClick={() => chooseCategory(category.id)}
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
              disabled={!selected.symbols.length}
              onClick={() => void copyCategory()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              <CopyIcon size={13} />
              {searching ? t('Copy results', '复制结果') : t('Copy all', '复制本类')}
            </button>
          </div>
          {current ? (
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
              <aside className="flex flex-wrap items-center gap-3 rounded-xl bg-sunken/50 p-3 lg:col-start-2 lg:row-start-1 lg:flex-col lg:gap-5 lg:py-7">
                <span className="text-4xl lg:text-6xl">{displaySymbol(selected.id, current)}</span>
                <span className="min-w-0 flex-1 wrap-anywhere font-mono text-[13px] text-muted">
                  {symbolCodePoints(current)}
                </span>
                <button
                  type="button"
                  className="flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 text-[13px]"
                  onClick={() => void copySymbol(current, selected.id)}
                >
                  <CopyIcon size={14} />
                  {t('Copy', '复制')}
                </button>
              </aside>
              <SymbolGrid
                selected={current}
                onInspect={setInspected}
                categoryId={selected.id}
                symbols={selected.symbols}
                size={symbolSize}
                showGuides={showGuides}
                onCopy={(symbol) => void copySymbol(symbol, selected.id)}
              />
            </div>
          ) : (
            <p role="status" className="py-12 text-center text-sm text-muted">
              {t(
                'No matches. Try a symbol or Unicode code point.',
                '未找到匹配项，请尝试输入符号或 Unicode 码点。',
              )}
            </p>
          )}
        </div>
      </section>

      <ToolGuide id="symbols" />
    </div>
  );
}
