import { SYMBOL_CATEGORIES, type SymbolCategory } from '../data/symbols';
import { t } from './i18n';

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

/** Category label in the active UI language. Call at render or format time. */
export function categoryLabel(category: SymbolCategory): string {
  return t(category.nameEn, category.name);
}

/** Optional category note in the active UI language; null when the category has none. */
export function categoryNote(category: SymbolCategory): string | null {
  const note = t(category.noteEn ?? '', category.note ?? '');
  return note === '' ? null : note;
}

export function symbolAriaLabel(categoryId: string, symbol: string): string {
  if (categoryId === 'combineMarks') return t('combining mark', '组合符号');
  if (isInvisibleSymbol(symbol)) return t('invisible character', '不可见字符');
  if (/^\p{M}+$/u.test(symbol)) return t('combining mark', '组合符号');
  return symbol;
}

export function copyAllText(category: SymbolCategory): string {
  return category.symbols.join(' ');
}
