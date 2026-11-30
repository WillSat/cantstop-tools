import { useMemo, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { SymbolGrid, type SymbolGridSize } from '../components/symbols/SymbolGrid';
import { CopyIcon, CloseIcon, SearchIcon } from '../components/icons';
import { copyText } from '../lib/clipboard';
import {
  SEARCH_LIMIT,
  SYMBOL_CATEGORIES,
  SYMBOL_TOTAL,
  copyAllText,
  searchSymbols,
  symbolAriaLabel,
} from '../lib/symbols';

export function SymbolsPage() {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(SYMBOL_CATEGORIES[0].id);
  const [query, setQuery] = useState('');
  const [symbolSize, setSymbolSize] = useState<SymbolGridSize>('small');
  const [showGuides, setShowGuides] = useState(false);

  usePageMeta(
    '特殊符号大全 · Cantstop Tools',
    '浏览器本地特殊符号大全：标点、数学、箭头、图形、货币、字母、音乐、表情等 Unicode 符号，点击即可复制。',
  );

  const selected = useMemo(
    () => SYMBOL_CATEGORIES.find((category) => category.id === selectedId) ?? SYMBOL_CATEGORIES[0],
    [selectedId],
  );
  const searching = query.trim().length > 0;
  const search = useMemo(() => searchSymbols(query), [query]);

  const copySymbol = async (symbol: string, categoryId: string) => {
    const ok = await copyText(symbol);
    const label = symbolAriaLabel(categoryId, symbol);
    toast.push(ok ? `已复制 ${label}` : '复制失败，请手动选择', ok ? 'success' : 'error');
  };

  const copyCategory = async () => {
    const ok = await copyText(copyAllText(selected));
    toast.push(
      ok ? `已复制 ${selected.symbols.length.toLocaleString()} 个符号` : '复制失败，请手动选择',
      ok ? 'success' : 'error',
    );
  };

  const selectCategory = (id: string) => {
    setSelectedId(id);
    setQuery('');
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title="特殊符号大全" />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="relative block w-full sm:max-w-[360px]">
              <SearchIcon
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="搜索分类或字符"
                placeholder="搜索分类或字符"
                className="h-10 w-full rounded-xl border border-line bg-surface pl-9 pr-9 text-[12px] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-faint transition-colors hover:bg-sunken hover:text-ink"
                >
                  <CloseIcon size={13} />
                </button>
              ) : null}
            </label>
            <span className="font-mono text-[9.5px] tracking-[0.03em] text-faint">
              {SYMBOL_CATEGORIES.length} 类 · {SYMBOL_TOTAL.toLocaleString()} 个符号
            </span>
          </div>

          <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:overflow-visible">
            {SYMBOL_CATEGORIES.map((category) => {
              const active = !searching && category.id === selected.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectCategory(category.id)}
                  className={`h-8 shrink-0 rounded-full border px-3 text-[10.5px] transition-colors ${
                    active
                      ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                      : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {category.name}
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
                aria-label="显示字符参考线"
                onClick={() => setShowGuides((visible) => !visible)}
                className="flex items-center gap-2 text-[8.5px] text-faint transition-colors hover:text-ink"
              >
                <span
                  className={`relative h-4 w-7 rounded-full transition-colors ${
                    showGuides ? 'bg-accent/70' : 'bg-line-strong/50'
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 size-3 rounded-full bg-white shadow-sm transition-transform ${
                      showGuides ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </span>
                字符参考线
              </button>

              {showGuides ? (
                <div className="flex flex-wrap items-center gap-3 text-[8.5px] text-faint" aria-hidden="true">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-warn/70" />
                    大写线
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-accent/60" />
                    x 字高
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-[0.5px] w-4 bg-ink/30" />
                    基线
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[8.5px] text-faint">显示</span>
              <div
                className="flex gap-0.5 rounded-md bg-sunken p-0.5"
                role="group"
                aria-label="符号显示大小"
              >
                {([
                  { id: 'small', label: '小' },
                  { id: 'large', label: '大' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={symbolSize === item.id}
                    onClick={() => setSymbolSize(item.id)}
                    className={`h-6 rounded px-2 text-[9.5px] transition-colors ${
                      symbolSize === item.id
                        ? 'bg-surface font-medium text-ink shadow-sm'
                        : 'text-muted hover:text-ink'
                    }`}
                    title={item.id === 'small' ? '小模式' : '大模式'}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5">
          {searching ? (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-[14px] font-medium text-ink">搜索结果</h2>
                <span className="font-mono text-[9.5px] text-faint">
                  {search.total.toLocaleString()} 个{search.truncated ? ` · 显示前 ${SEARCH_LIMIT}` : ''}
                </span>
              </div>
              {search.groups.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 text-center">
                  <SearchIcon size={20} className="text-faint" />
                  <p className="text-[11.5px] text-muted">没有找到相关符号</p>
                  <p className="text-[10px] text-faint">可以尝试分类名、符号，或清空搜索</p>
                </div>
              ) : (
                <div className="mt-5 space-y-6">
                  {search.groups.map((group) => (
                    <section key={group.id}>
                      <div className="mb-2.5 flex items-baseline justify-between gap-3">
                        <h3 className="text-[11px] font-medium text-ink">{group.name}</h3>
                        <span className="font-mono text-[9px] text-faint">
                          {group.matched.toLocaleString()}
                        </span>
                      </div>
                      <SymbolGrid
                        categoryId={group.id}
                        symbols={group.symbols}
                        size={symbolSize}
                        showGuides={showGuides}
                        onCopy={(symbol) => void copySymbol(symbol, group.id)}
                      />
                    </section>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h2 className="text-[14px] font-medium text-ink">{selected.name}</h2>
                    <span className="font-mono text-[9.5px] text-faint">
                      {selected.symbols.length.toLocaleString()} 个
                    </span>
                  </div>
                  {selected.note ? (
                    <p className="mt-1.5 max-w-[720px] text-[10px] leading-relaxed text-faint">
                      {selected.note}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void copyCategory()}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[10.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  <CopyIcon size={12} />
                  复制本类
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
            </>
          )}
        </div>
      </section>
    </div>
  );
}
