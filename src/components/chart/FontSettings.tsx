import { useEffect, useState } from 'react';
import {
  customFontId,
  fontDefaults,
  fontFamily,
  fontName,
  plotFonts,
  validFontName,
} from '../../lib/chartFonts';
import type { Figure, UpdateFigure } from '../../lib/chartFigure';
import { t } from '../../lib/i18n';

function LocalFont({ f, set }: { f: Figure; set: UpdateFigure }) {
  const [missing, flag] = useState('');
  const name = f.customFont.trim();
  useEffect(() => {
    if (!name || !validFontName(name) || !window.FontFace) return;
    let active = true;
    const timer = setTimeout(() => {
      new FontFace('Plot font check', 'local("' + name + '")').load().then(
        () => {
          if (active) flag('');
        },
        () => {
          if (active) flag(name);
        },
      );
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [name]);
  return (
    <>
      <label>
        {t('Local font family', '本机字体名称')}
        <input
          maxLength={80}
          value={f.customFont}
          placeholder={t('e.g. Avenir Next', '例如 宋体、Avenir Next')}
          onChange={(e) => {
            if (validFontName(e.target.value)) set({ customFont: e.target.value });
          }}
        />
      </label>
      {!!name && missing === name && (
        <p role="status" className="editor-problem">
          {t(
            'Could not confirm this local font. Check its name and the preview.',
            '浏览器未能确认此字体，请检查字体名称和预览效果。',
          )}
        </p>
      )}
    </>
  );
}

export function FontSettings({ f, set }: { f: Figure; set: UpdateFigure }) {
  const roles = [
    ['titleFont', t('Title & panel letter', '图标题与子图编号')],
    ['axisFont', t('Axis titles', '坐标轴标题')],
    ['noteFont', t('Annotations', '标注文字')],
  ] as const;
  const active = roles.filter(([key]) => f[key] !== -1);
  const bundled = (id: number) => id === 6 || id === 7;
  const options = plotFonts.map((name, id) => (
    <option key={name} value={id}>
      {fontName(id)}
      {bundled(id) ? t(' · embedded', ' · 内嵌') : ''}
    </option>
  ));
  return (
    <div className="plot-fonts" id="plot-fonts" tabIndex={-1}>
      <div className="flex items-center justify-between gap-2">
        <h2>{t('Typography', '字体排版')}</h2>
        <button
          className="reset-fonts"
          onClick={() => set({ ...fontDefaults, font: 0, fontSize: 17 })}
        >
          {t('Reset type', '重置字体')}
        </button>
      </div>
      <div className="type-proof">
        <div className="flex items-center justify-between gap-2">
          <strong className="truncate">
            {f.font === customFontId
              ? f.customFont.trim() || t('Local font', '本机字体')
              : fontName(f.font)}
          </strong>
          <span className="plot-badge">
            {bundled(f.font) ? t('Embedded in SVG', 'SVG 内嵌') : t('System font', '系统字体')}
          </span>
        </div>
        <div
          className="type-sample"
          style={{
            fontFamily: fontFamily(f),
            fontSize: f.fontSize,
            fontWeight: f.boldLabels ? 700 : 400,
          }}
        >
          {t('Signal', '信号强度')} <span>Aa ± 0.05</span> <span>αβ μm R²</span>
        </div>
      </div>
      <div className="pair family-pickers">
        <label>
          {t('Typeface', '主字体')}
          <select value={f.font} onChange={(e) => set({ font: +e.target.value })}>
            {options}
          </select>
        </label>
        <label>
          {t('Chinese text', '中文字体')}
          <select value={f.chineseFont} onChange={(e) => set({ chineseFont: +e.target.value })}>
            {[
              t('Automatic', '自动匹配'),
              t('Hei · Sans', '黑体'),
              t('Song · Serif', '宋体'),
              t('Kai', '楷体'),
              t('FangSong', '仿宋'),
            ].map((name, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {(f.font === customFontId || active.some(([key]) => f[key] === customFontId)) && (
        <LocalFont f={f} set={set} />
      )}
      <label>
        <span className="flex justify-between gap-1">
          {t('Font size (px)', '字号 (px)')}{' '}
          <span className="font-mono text-accent">{f.fontSize}</span>
        </span>
        <input
          type="range"
          min={12}
          max={22}
          aria-label={t('Font size (px)', '字号 (px)')}
          value={f.fontSize}
          onChange={(e) => set({ fontSize: +e.target.value })}
        />
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          checked={f.boldLabels}
          onChange={(e) => set({ boldLabels: e.target.checked })}
        />
        {t('Bold labels', '加粗图中文字')}
      </label>
      <details>
        <summary>
          {t('Set fonts by element', '按元素设置字体')}
          {active.length > 0 ? ' · ' + active.length : ''}
        </summary>
        <div className="grid gap-3 pb-3">
          {roles.map(([key, label]) => (
            <label key={key}>
              {label}
              <select value={f[key]} onChange={(e) => set({ [key]: +e.target.value })}>
                <option value={-1}>{t('Match main typeface', '跟随主字体')}</option>
                {options}
              </select>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
