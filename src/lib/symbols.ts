import { SYMBOL_CATEGORIES, type SymbolCategory } from '../data/symbols';

export { SYMBOL_CATEGORIES };
export type { SymbolCategory };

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

export function copyAllText(category: SymbolCategory): string {
  return category.symbols.join(' ');
}
