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

export function symbolCodePoints(symbol: string): string {
  return Array.from(
    symbol,
    (char) => 'U+' + char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'),
  ).join(' ');
}

export function findSymbols(query: string): string[] {
  const value = query.trim();
  if (!value) return [];
  const normalized = value.toLowerCase();
  const code = /^(?:u\+|0x)?([0-9a-f]{4,6})$/i.exec(value);
  const matches = new Set<string>();
  for (const group of SYMBOL_CATEGORIES) {
    const categoryMatch =
      group.name.includes(value) || group.nameEn.toLowerCase().includes(normalized);
    for (const symbol of group.symbols) {
      if (
        categoryMatch ||
        symbol.includes(value) ||
        (code && Array.from(symbol).some((char) => char.codePointAt(0) === parseInt(code[1], 16)))
      )
        matches.add(symbol);
    }
  }
  return [...matches];
}
