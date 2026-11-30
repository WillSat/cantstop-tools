import { displaySymbol, symbolAriaLabel } from '../../lib/symbols';
import { cn } from '../../lib/utils';

interface SymbolGridProps {
  categoryId: string;
  symbols: string[];
  onCopy: (symbol: string) => void;
}

export function SymbolGrid({ categoryId, symbols, onCopy }: SymbolGridProps) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(48px,1fr))] sm:gap-2">
      {symbols.map((symbol, index) => {
        const display = displaySymbol(categoryId, symbol);
        return (
          <button
            key={`${symbol}-${index}`}
            type="button"
            title={`复制 ${display}`}
            aria-label={`复制 ${symbolAriaLabel(categoryId, symbol)}`}
            onClick={() => onCopy(symbol)}
            className={cn(
              'relative flex aspect-square items-center justify-center rounded-xl border border-line bg-surface text-[22px] leading-none text-ink transition-colors',
              'hover:border-accent/50 hover:bg-accent-soft focus-visible:border-accent focus-visible:outline-none',
            )}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-[34.5%] border-t border-dotted border-line-strong/70"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-[44%] border-t border-dashed border-accent/40"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-2 top-[68%] border-t border-line-strong/80"
            />
            <span className="relative z-10 whitespace-nowrap text-center">{display}</span>
          </button>
        );
      })}
    </div>
  );
}
