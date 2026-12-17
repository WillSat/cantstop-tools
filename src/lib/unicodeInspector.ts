import { t } from './i18n';
const names: Record<number, readonly [string, string]> = {
  0: ['Null', '空字符'],
  9: ['Tab', '制表符'],
  10: ['Line feed', '换行符'],
  13: ['Carriage return', '回车符'],
  32: ['Space', '空格'],
  0xa0: ['No-break space', '不换行空格'],
  0xad: ['Soft hyphen', '软连字符'],
  0x200b: ['Zero width space', '零宽空格'],
  0x200c: ['Zero width non-joiner', '零宽非连接符'],
  0x200d: ['Zero width joiner', '零宽连接符'],
  0x200e: ['Left-to-right mark', '从左到右标记'],
  0x200f: ['Right-to-left mark', '从右到左标记'],
  0x2060: ['Word joiner', '单词连接符'],
  0x3000: ['Ideographic space', '全角空格'],
  0xfeff: ['BOM / zero width no-break space', 'BOM / 零宽不换行空格'],
};
const encoder = new TextEncoder();
export function invisible(char: string) {
  return /[\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}\p{Cf}\u2800]/u.test(char);
}
function hex(value: number, width = 4) {
  return value.toString(16).toUpperCase().padStart(width, '0');
}
export function inspect(char: string) {
  const code = char.codePointAt(0)!;
  const name = names[code];
  const kind = name
    ? t(...name)
    : /\p{Variation_Selector}/u.test(char)
      ? t('Variation selector', '变体选择符')
      : /\p{Bidi_Control}/u.test(char)
        ? t('Bidi control', '双向控制符')
        : /\p{White_Space}/u.test(char)
          ? t('Whitespace', '空白字符')
          : invisible(char)
            ? t('Hidden / control', '隐藏或控制字符')
            : /\p{Mark}/u.test(char)
              ? t('Combining mark', '组合标记')
              : /\p{Letter}/u.test(char)
                ? t('Letter', '字母或文字')
                : /\p{Number}/u.test(char)
                  ? t('Number', '数字')
                  : /\p{Punctuation}/u.test(char)
                    ? t('Punctuation', '标点')
                    : t('Symbol / other', '符号或其他');
  return {
    kind,
    point: 'U+' + hex(code),
    utf8: Array.from(encoder.encode(char), (n) => hex(n, 2)).join(' '),
    utf16: char
      .split('')
      .map((c) => hex(c.charCodeAt(0)))
      .join(' '),
  };
}
