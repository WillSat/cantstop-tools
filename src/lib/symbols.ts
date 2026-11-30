import { SYMBOL_CATEGORIES, SYMBOL_TOTAL, type SymbolCategory } from '../data/symbols';

export { SYMBOL_CATEGORIES, SYMBOL_TOTAL };
export type { SymbolCategory };

export const SEARCH_LIMIT = 300;

function isInvisibleSymbol(symbol: string): boolean {
  return symbol === '\u2800' || /^[\p{Cf}\p{Cc}\p{Zs}]+$/u.test(symbol);
}

export function displaySymbol(categoryId: string, symbol: string): string {
  if (categoryId === 'combineMarks') return `◌${symbol}`;
  if (isInvisibleSymbol(symbol)) return '␣';
  if (/^\p{M}+$/u.test(symbol)) return `◌${symbol}`;
  return symbol;
}

export function symbolAriaLabel(categoryId: string, symbol: string): string {
  if (categoryId === 'combineMarks') return '组合符号';
  if (isInvisibleSymbol(symbol)) return '不可见字符';
  if (/^\p{M}+$/u.test(symbol)) return '组合符号';
  return symbol;
}

export interface SymbolSearchGroup extends SymbolCategory {
  matched: number;
}

export interface SymbolSearchResult {
  groups: SymbolSearchGroup[];
  total: number;
  truncated: boolean;
}

export function searchSymbols(query: string): SymbolSearchResult {
  const needle = query.trim().toLowerCase();
  if (!needle) return { groups: [], total: 0, truncated: false };

  let total = 0;
  let remaining = SEARCH_LIMIT;
  const groups: SymbolSearchGroup[] = [];

  for (const category of SYMBOL_CATEGORIES) {
    const categoryMatches = category.name.toLowerCase().includes(needle);
    const matchedSymbols = categoryMatches
      ? category.symbols
      : category.symbols.filter((symbol) => symbol.toLowerCase().includes(needle));
    if (matchedSymbols.length === 0) continue;

    total += matchedSymbols.length;
    if (remaining > 0) {
      const shown = matchedSymbols.slice(0, remaining);
      groups.push({ ...category, symbols: shown, matched: matchedSymbols.length });
      remaining -= shown.length;
    }
  }

  return { groups, total, truncated: total > SEARCH_LIMIT };
}

export function copyAllText(category: SymbolCategory): string {
  return category.symbols.join(' ');
}
