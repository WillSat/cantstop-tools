/**
 * Unicode "fancy text" styles built from the Mathematical Alphanumeric Symbols
 * block (plus circled / squared / fullwidth letters).
 *
 * Several codepoints in the mathematical block are unassigned and have no
 * visual glyph, so the corresponding letters use the legacy letterlike
 * symbols instead (e.g. script B -> U+212C, double-struck Z -> U+2124).
 */

export interface FancyTextStyle {
  id: string;
  labelEn: string;
  labelZh: string;
}

interface StyleSpec extends FancyTextStyle {
  /** Codepoint of uppercase A. */
  upperBase: number;
  /** Codepoint of lowercase a; null means lowercase reuses the uppercase glyphs. */
  lowerBase: number | null;
  /** Letter index (A=0) -> explicit replacement codepoint. */
  upperExceptions?: Record<number, number>;
  lowerExceptions?: Record<number, number>;
}

const SPECS: StyleSpec[] = [
  {
    id: 'bold',
    labelEn: 'Bold',
    labelZh: '粗体',
    upperBase: 0x1d400,
    lowerBase: 0x1d41a,
  },
  {
    id: 'italic',
    labelEn: 'Italic',
    labelZh: '斜体',
    upperBase: 0x1d434,
    lowerBase: 0x1d44e,
    // U+1D455 is reserved; ℎ (U+210E PLANCK CONSTANT) stands in for italic h.
    lowerExceptions: { 7: 0x210e },
  },
  {
    id: 'bold-italic',
    labelEn: 'Bold italic',
    labelZh: '粗斜体',
    upperBase: 0x1d468,
    lowerBase: 0x1d482,
  },
  {
    id: 'script',
    labelEn: 'Script',
    labelZh: '手写体',
    upperBase: 0x1d49c,
    lowerBase: 0x1d4b6,
    // B E F H I L M R are unassigned in the run and use letterlike symbols.
    upperExceptions: {
      1: 0x212c,
      4: 0x2130,
      5: 0x2131,
      7: 0x210b,
      8: 0x2110,
      11: 0x2112,
      12: 0x2133,
      17: 0x211b,
    },
    // e g o are unassigned in the run and use letterlike symbols.
    lowerExceptions: { 4: 0x212f, 6: 0x210a, 14: 0x2134 },
  },
  {
    id: 'bold-script',
    labelEn: 'Bold script',
    labelZh: '粗手写体',
    upperBase: 0x1d4d0,
    lowerBase: 0x1d4ea,
  },
  {
    id: 'fraktur',
    labelEn: 'Fraktur',
    labelZh: '哥特体',
    upperBase: 0x1d504,
    lowerBase: 0x1d51e,
    // C H I R are unassigned in the run and use letterlike symbols.
    upperExceptions: { 2: 0x212d, 7: 0x210c, 8: 0x2111, 17: 0x211c },
  },
  {
    id: 'double-struck',
    labelEn: 'Double-struck',
    labelZh: '空心体',
    upperBase: 0x1d538,
    lowerBase: 0x1d552,
    // C H N P Q R Z use the familiar blackboard-bold letterlike symbols.
    upperExceptions: {
      2: 0x2102,
      7: 0x210d,
      13: 0x2115,
      15: 0x2119,
      16: 0x211a,
      17: 0x211d,
      25: 0x2124,
    },
  },
  {
    id: 'sans',
    labelEn: 'Sans',
    labelZh: '无衬线',
    upperBase: 0x1d5a0,
    lowerBase: 0x1d5ba,
  },
  {
    id: 'sans-bold',
    labelEn: 'Sans bold',
    labelZh: '粗无衬线',
    upperBase: 0x1d5d4,
    lowerBase: 0x1d5ee,
  },
  {
    id: 'monospace',
    labelEn: 'Monospace',
    labelZh: '等宽体',
    upperBase: 0x1d670,
    lowerBase: 0x1d68a,
  },
  {
    id: 'circled',
    labelEn: 'Circled',
    labelZh: '圆圈',
    upperBase: 0x24b6,
    lowerBase: 0x24d0,
  },
  {
    id: 'squared',
    labelEn: 'Squared',
    labelZh: '方块',
    upperBase: 0x1f130,
    // Unicode only has squared capitals; both cases map to them.
    lowerBase: null,
  },
  {
    id: 'fullwidth',
    labelEn: 'Fullwidth',
    labelZh: '全角',
    upperBase: 0xff21,
    lowerBase: 0xff41,
  },
];

export const FANCY_TEXT_STYLES: ReadonlyArray<FancyTextStyle> = SPECS.map(
  ({ id, labelEn, labelZh }) => ({ id, labelEn, labelZh }),
);

interface CompiledStyle extends FancyTextStyle {
  upper: string[];
  lower: string[];
}

function compile(spec: StyleSpec): CompiledStyle {
  const upper: string[] = [];
  const lower: string[] = [];
  for (let index = 0; index < 26; index += 1) {
    const upperCode = spec.upperExceptions?.[index] ?? spec.upperBase + index;
    upper.push(String.fromCodePoint(upperCode));
    const lowerCode =
      spec.lowerBase === null
        ? upperCode
        : (spec.lowerExceptions?.[index] ?? spec.lowerBase + index);
    lower.push(String.fromCodePoint(lowerCode));
  }
  return { id: spec.id, labelEn: spec.labelEn, labelZh: spec.labelZh, upper, lower };
}

const COMPILED = SPECS.map(compile);
const COMPILED_BY_ID = new Map(COMPILED.map((style) => [style.id, style]));

const UPPER_A = 65;
const UPPER_Z = 90;
const LOWER_A = 97;
const LOWER_Z = 122;

export function convertFancyText(text: string, styleId: string): string {
  const style = COMPILED_BY_ID.get(styleId);
  if (!style) return text;

  const parts: string[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= UPPER_A && code <= UPPER_Z) {
      parts.push(style.upper[code - UPPER_A]);
    } else if (code >= LOWER_A && code <= LOWER_Z) {
      parts.push(style.lower[code - LOWER_A]);
    } else {
      parts.push(text[index]);
    }
  }
  return parts.join('');
}

export interface FancyTextResult {
  style: FancyTextStyle;
  value: string;
}

/** Convert once for every style so the page can render a single pass. */
export function convertAllFancyText(text: string): FancyTextResult[] {
  return COMPILED.map((style) => ({
    style: { id: style.id, labelEn: style.labelEn, labelZh: style.labelZh },
    value: convertFancyText(text, style.id),
  }));
}
