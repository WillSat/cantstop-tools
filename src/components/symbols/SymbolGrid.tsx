import { displaySymbol, symbolAriaLabel } from '../../lib/symbols';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

export type SymbolGridSize = 'small' | 'large';

interface SymbolGridProps {
  categoryId: string;
  symbols: string[];
  size?: SymbolGridSize;
  showGuides?: boolean;
  onCopy: (symbol: string) => void;
}

export function SymbolGrid({
  categoryId,
  symbols,
  size = 'small',
  showGuides = false,
  onCopy,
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
            onClick={() => onCopy(symbol)}
            className={cn(
              'relative flex aspect-square items-center justify-center border border-line bg-surface leading-none text-ink transition-colors',
              large ? 'rounded-2xl' : 'rounded-xl',
              'hover:border-accent/50 hover:bg-accent-soft focus-visible:border-accent focus-visible:outline-none',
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
