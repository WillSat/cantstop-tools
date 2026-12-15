import { displaySymbol, symbolAriaLabel } from '../../lib/symbols';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

export type SymbolGridSize = 'small' | 'large';

interface SymbolGridProps {
  categoryId: string;
  symbols: string[];
  size?: SymbolGridSize;
  showGuides?: boolean;
  selected: string;
  onInspect: (symbol: string) => void;
  onCopy: (symbol: string) => void;
}

export function SymbolGrid({
  categoryId,
  symbols,
  size = 'small',
  showGuides = false,
  onCopy,
  selected,
  onInspect,
}: SymbolGridProps) {
  const large = size === 'large';

  return (
    <div
      className={cn(
        'grid',
        large
          ? 'grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(68px,1fr))] sm:gap-2.5'
          : 'grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(48px,1fr))] sm:gap-2',
      )}
    >
      {symbols.map((symbol, index) => {
        const display = displaySymbol(categoryId, symbol);
        const label = symbolAriaLabel(categoryId, symbol);
        return (
          <button
            key={`${symbol}-${index}`}
            type="button"
            title={t(`Copy ${display}`, `复制 ${display}`)}
            aria-label={t(`Copy ${label}`, `复制 ${label}`)}
            tabIndex={selected === symbol ? 0 : -1}
            onFocus={() => onInspect(symbol)}
            onClick={() => {
              onInspect(symbol);
              onCopy(symbol);
            }}
            onKeyDown={(e) => {
              if (
                !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)
              )
                return;
              const grid = e.currentTarget.parentElement!;
              const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
              const targets: Record<string, number> = {
                ArrowLeft: index - 1,
                ArrowRight: index + 1,
                ArrowUp: index - columns,
                ArrowDown: index + columns,
                Home: 0,
                End: symbols.length - 1,
              };
              e.preventDefault();
              const next = grid.children.item(targets[e.key]);
              if (next instanceof HTMLButtonElement) next.focus();
            }}
            className={cn(
              'relative flex aspect-square items-center justify-center border border-line bg-surface leading-none text-ink transition-colors',
              large ? 'rounded-xl' : 'rounded-lg',
              selected === symbol && 'ring-2 ring-accent ring-inset',
              'hover:border-accent/50 hover:bg-accent-soft focus-visible:z-10 focus-visible:border-accent',
            )}
          >
            {showGuides ? (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 top-[34.5%] h-[0.5px] bg-warn/70"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 top-[44%] h-[0.5px] bg-accent/60"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 top-[68%] h-[0.5px] bg-ink/30"
                />
              </>
            ) : null}
            <span
              className={cn(
                'relative z-10 whitespace-nowrap text-center',
                large ? 'text-[28px] sm:text-[32px]' : 'text-[22px]',
              )}
            >
              {display}
            </span>
          </button>
        );
      })}
    </div>
  );
}
