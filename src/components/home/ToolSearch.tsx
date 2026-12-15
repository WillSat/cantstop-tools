import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRightIcon, CloseIcon, SearchIcon } from '../icons';
import { t } from '../../lib/i18n';
import { TOOL_CATEGORIES } from '../../lib/tools';

function escapeSearchPattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A whole word in descriptions, so "base" does not match "worker-based". */
function containsWholeWord(text: string, token: string): boolean {
  if (!/^[a-z0-9]+$/i.test(token)) return text.includes(token);
  return new RegExp(`(^|[^a-z0-9])${escapeSearchPattern(token)}($|[^a-z0-9])`, 'i').test(text);
}

type ToolGroup = (typeof TOOL_CATEGORIES)[number];
type SearchResult = { tool: ToolGroup['tools'][number]; group: ToolGroup };

export function ToolSearch({
  groups = TOOL_CATEGORIES,
  compact = false,
}: {
  groups?: readonly ToolGroup[];
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const activeOption = useRef<HTMLAnchorElement>(null);
  const keyboardNavigation = useRef(false);
  const normalizedQuery = query.trim().toLowerCase();

  const results = useMemo<SearchResult[]>(() => {
    const tokens = normalizedQuery ? normalizedQuery.split(/\s+/) : [];
    if (tokens.length === 0) return [];

    return groups.flatMap((group) =>
      group.tools
        .filter((tool) => {
          const primary = [
            group.category[0],
            group.category[1],
            tool.title[0],
            tool.title[1],
            ...tool.tags.flat(),
          ]
            .join(' ')
            .toLowerCase();
          const description = [...tool.description, ...(tool.metaDescription ?? [])]
            .join(' ')
            .toLowerCase();
          return tokens.every(
            (token) => primary.includes(token) || containsWholeWord(description, token),
          );
        })
        .map((tool) => ({ tool, group })),
    );
  }, [normalizedQuery, groups]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (
        !searchRef.current?.getClientRects().length ||
        event.defaultPrevented ||
        target?.closest('math-field,[role="dialog"]')
      )
        return;
      event.preventDefault();
      searchRef.current.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !activeOption.current) return;
    if (keyboardNavigation.current) {
      activeOption.current.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [open, activeIndex, normalizedQuery]);

  const updateQuery = (value: string) => {
    keyboardNavigation.current = true;
    setQuery(value);
    setActiveIndex(0);
    setOpen(value.trim().length > 0);
  };

  const close = () => setOpen(false);

  const selectResult = (result: SearchResult) => {
    close();
    navigate(result.tool.to);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    keyboardNavigation.current = true;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (results.length === 0) return;
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) {
        setOpen(true);
        setActiveIndex(delta === 1 ? 0 : results.length - 1);
      } else {
        setActiveIndex((index) => (index + delta + results.length) % results.length);
      }
      return;
    }
    if (event.key === 'Enter') {
      if (open && results[activeIndex]) {
        event.preventDefault();
        selectResult(results[activeIndex]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (open) close();
      else if (query) updateQuery('');
    }
  };

  const showPanel = open && normalizedQuery.length > 0;
  const listboxId = 'tool-search-results';

  return (
    <>
      <div
        ref={searchWrapRef}
        className={
          compact
            ? 'relative w-[238px]'
            : 'relative col-span-2 w-full min-w-0 sm:w-[clamp(240px,36vw,380px)]'
        }
        onBlur={(event) => {
          const nextTarget = event.relatedTarget as Node | null;
          // When the pointer goes down on a result, the browser can blur
          // the input before the link receives its click. Do not tear down
          // the popover in that case; the outside-pointer listener closes
          // it when the click actually lands elsewhere.
          if (!nextTarget) return;
          if (!event.currentTarget.contains(nextTarget)) close();
        }}
      >
        <SearchIcon
          size={15}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
        />
        <input
          ref={searchRef}
          type="text"
          value={query}
          onChange={(event) => updateQuery(event.target.value)}
          onFocus={() => {
            if (query.trim()) setOpen(true);
          }}
          onKeyDown={onSearchKeyDown}
          role="combobox"
          aria-label={t('Search tools', '搜索工具')}
          aria-expanded={showPanel}
          aria-controls={showPanel && results.length ? listboxId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            showPanel && results[activeIndex] ? `tool-search-option-${activeIndex}` : undefined
          }
          placeholder={t('Search tools', '搜索工具')}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          className={`w-full rounded-full border border-line bg-surface pl-10 pr-9 text-base sm:text-sm text-ink transition-colors placeholder:text-faint focus:border-accent ${compact ? 'h-10' : 'h-11'}`}
        />
        {query ? (
          <button
            type="button"
            aria-label={t('Clear search', '清除搜索')}
            onClick={() => {
              updateQuery('');
              searchRef.current?.focus();
            }}
            className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-faint transition-colors hover:bg-sunken hover:text-ink"
          >
            <CloseIcon size={12} />
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-raised px-1.5 py-0.5 font-mono text-[11px] text-faint sm:block"
          >
            /
          </span>
        )}

        {showPanel ? (
          <div className="absolute left-0 sm:left-auto sm:right-0 top-[calc(100%+0.5rem)] z-40 w-full sm:w-[26rem] overflow-hidden rounded-2xl border border-line bg-surface shadow-float">
            <div className="flex items-center justify-between border-b border-line px-3.5 py-2">
              <span className="mono-label">{t('Search results', '搜索结果')}</span>
              <span className="font-mono text-[9px] text-faint">
                {String(results.length).padStart(2, '0')}
              </span>
            </div>

            {results.length > 0 ? (
              <div
                id={listboxId}
                role="listbox"
                aria-label={t('Matching tools', '匹配工具')}
                className="max-h-[min(56vh,420px)] overflow-y-auto p-1.5"
              >
                {results.map((result, index) => {
                  const title = t(result.tool.title[0], result.tool.title[1]);
                  const category = t(result.group.category[0], result.group.category[1]);
                  return (
                    <Link
                      key={result.tool.to}
                      id={`tool-search-option-${index}`}
                      to={result.tool.to}
                      role="option"
                      ref={index === activeIndex ? activeOption : undefined}
                      tabIndex={-1}
                      aria-selected={index === activeIndex}
                      onClick={close}
                      onMouseMove={() => {
                        keyboardNavigation.current = false;
                        setActiveIndex(index);
                      }}
                      className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors ${
                        index === activeIndex ? 'bg-sunken' : 'hover:bg-sunken/70'
                      }`}
                    >
                      <span className="mono-label w-5 shrink-0">{result.tool.index}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-description font-medium text-ink">{title}</p>
                        <p className="mt-0.5 truncate text-xs text-faint">{category}</p>
                      </div>
                      <ArrowRightIcon size={13} className="shrink-0 text-faint" />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 py-8 text-center">
                <p className="wrap-anywhere text-xs text-muted">
                  {t(`No tools match “${query.trim()}”`, `没有找到与“${query.trim()}”匹配的工具`)}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    updateQuery('');
                    searchRef.current?.focus();
                  }}
                  className="mt-2 inline-flex min-h-9 items-center px-1 text-[10.5px] text-faint underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
                >
                  {t('Clear search', '清除搜索')}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {normalizedQuery
          ? t(
              `${results.length} ${results.length === 1 ? 'tool' : 'tools'} found`,
              `找到 ${results.length} 个工具`,
            )
          : ''}
      </p>
    </>
  );
}
