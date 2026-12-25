import { t } from './i18n';

// The first four IDs belong to the original v1 project format. Append new IDs.
export const plotFonts = [
  'Arial',
  'Georgia',
  'Times New Roman',
  'Monospace',
  'Helvetica',
  'Times',
  'STIXGeneral',
  'DejaVu Sans',
  'Palatino',
  'Verdana',
  'Courier New',
  'Custom',
] as const;
export const customFontId = plotFonts.indexOf('Custom');
export const fontDefaults = {
  chineseFont: 0,
  customFont: '',
  titleFont: -1,
  axisFont: -1,
  noteFont: -1,
  boldLabels: false,
};
export type FontSettings = typeof fontDefaults & { font: number };
export const chineseFonts = [
  '',
  '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", "Heiti SC"',
  '"Songti SC", SimSun, "Noto Serif CJK SC", "Source Han Serif SC", "STSong"',
  'Kaiti, KaiTi, STKaiti, "Kaiti SC", "AR PL UKai CN"',
  'FangSong, STFangsong, "FangSong SC"',
];
export function fontName(id: number) {
  if (id === customFontId) return t('Local font…', '自定义本机字体…');
  if (id === 3) return t('Monospace', '等宽字体');
  return plotFonts[id];
}
export function validFontName(name: string) {
  return name.length <= 80 && /^[\p{L}\p{N}\p{M} ._()-]*$/u.test(name);
}
export function fontFamily(f: FontSettings, override = -1) {
  const id = override < 0 ? f.font : override;
  const name = plotFonts[id];
  const serif = ['Georgia', 'Times New Roman', 'Times', 'STIXGeneral', 'Palatino'].includes(name);
  const mono = name === 'Monospace' || name === 'Courier New';
  const family =
    id === customFontId ? (validFontName(f.customFont) ? f.customFont.trim() : '') : name;
  const primary =
    name === 'Monospace' ? 'Menlo, Consolas, "Liberation Mono"' : family ? '"' + family + '"' : '';
  const alternate =
    name === 'Times'
      ? '"Times New Roman"'
      : name === 'Helvetica'
        ? 'Arial'
        : name === 'Palatino'
          ? '"Palatino Linotype"'
          : '';
  return [
    primary,
    alternate,
    chineseFonts[f.chineseFont || (serif ? 2 : 1)],
    mono ? 'monospace' : serif ? 'serif' : 'sans-serif',
  ]
    .filter(Boolean)
    .join(', ');
}
