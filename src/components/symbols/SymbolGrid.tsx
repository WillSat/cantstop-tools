import { displaySymbol, symbolAriaLabel } from '../../lib/symbols';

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
            className="flex aspect-square items-center justify-center rounded-xl border border-line bg-surface text-[22px] leading-none text-ink transition-colors hover:border-accent/50 hover:bg-accent-soft focus-visible:border-accent focus-visible:outline-none"
          >
            <span className="max-w-full overflow-hidden text-center">{display}</span>
          </button>
        );
      })}
    </div>
  );
}
