import { Guide } from '../common/Guide';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../ui/Toast';
import { CheckIcon, CopyIcon } from '../icons';
import { ColorPlane } from './ColorPlane';
import { HueWheel, type HueWheelMarker } from './HueWheel';
import { WaterCanvas } from './WaterCanvas';
import {
  HARMONIES,
  type HarmonyId,
  type HslColor,
  colorFormats,
  hexToHsl,
  hslToHex,
  normalizeHue,
  readableInk,
  schemeSwatches,
  swatchHexes,
} from '../../lib/color';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

const DEFAULT_HEX = '#A55C40';
const INITIAL_HSL: HslColor = hexToHsl(DEFAULT_HEX) ?? { h: 217, s: 0.91, l: 0.6 };

const FORMAT_LABELS = [
  ['hex', 'HEX'],
  ['rgb', 'RGB'],
  ['hsl', 'HSL'],
  ['hsv', 'HSV'],
  ['cmyk', 'CMYK'],
  ['lab', 'CIELAB'],
  ['lch', 'CIELCH'],
  ['oklch', 'OKLCH'],
] as const;

const HARMONY_SHORT: Record<HarmonyId, readonly [string, string]> = {
  same: ['Same hue', '同色'],
  complementary: ['Comp.', '互补'],
  split: ['Split', '分裂'],
  triadic: ['Triad', '三角'],
  square: ['Square', '方形'],
};

function normalizeHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(raw)) {
    return `#${raw
      .split('')
      .map((char) => char + char)
      .join('')
      .toUpperCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toUpperCase()}`;
  return null;
}

export function ColorTool() {
  const toast = useToast();
  const [hsl, setHsl] = useState<HslColor>(INITIAL_HSL);
  const [hexDraft, setHexDraft] = useState(hslToHex(INITIAL_HSL));
  const [selectedHarmony, setSelectedHarmony] = useState<HarmonyId>('complementary');
  const [texture, setTexture] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [copiedSwatch, setCopiedSwatch] = useState<string | null>(null);

  const hex = useMemo(() => hslToHex(hsl), [hsl]);
  const formats = useMemo(() => colorFormats(hsl), [hsl]);
  const ink = readableInk(hex);
  const harmony = HARMONIES.find((item) => item.id === selectedHarmony) ?? HARMONIES[0];
  const harmonyMarkers: HueWheelMarker[] = useMemo(() => {
    const colors = swatchHexes(hsl, selectedHarmony);
    return schemeSwatches(hsl, selectedHarmony).map((swatch, index) => ({
      h: swatch.h,
      color: colors[index],
      radius: selectedHarmony === 'same' ? 34 + index * 10 : 72,
      label: colors[index],
    }));
  }, [hsl, selectedHarmony]);

  useEffect(() => {
    setHexDraft(hex);
  }, [hex]);

  const updateHsl = (patch: Partial<HslColor>) => {
    setHsl((current) => ({ ...current, ...patch }));
  };

  const applyHex = (value: string) => {
    setHexDraft(value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`);
    const normalized = normalizeHex(value);
    if (!normalized) return;
    const next = hexToHsl(normalized);
    if (next) setHsl(next);
  };

  const copySwatch = async (swatch: string) => {
    try {
      await navigator.clipboard.writeText(swatch);
      setCopiedSwatch(swatch);
      window.setTimeout(() => setCopiedSwatch(null), 1400);
      toast.push(t(`Copied ${swatch}.`, `已复制 ${swatch}。`), 'success');
    } catch {
      toast.push(t('Could not copy this value.', '无法复制该值。'), 'error');
    }
  };

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1400);
      toast.push(t(`Copied ${label}.`, `已复制 ${label}。`), 'success');
    } catch {
      toast.push(t('Could not copy this value.', '无法复制该值。'), 'error');
    }
  };

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="min-w-0 p-4 sm:p-5">
            <div
              className="relative flex min-h-[178px] flex-col overflow-hidden rounded-xl px-5 py-4"
              style={{ backgroundColor: hex, color: ink }}
            >
              {texture && <WaterCanvas hex={hex} />}
              <div
                className="relative z-10 flex flex-1 flex-col justify-between"
                style={{
                  textShadow: !texture
                    ? undefined
                    : ink === '#FFFFFF'
                      ? '0 1px 3px rgba(0, 0, 0, 0.65), 0 2px 12px rgba(0, 0, 0, 0.5)'
                      : '0 1px 3px rgba(255, 255, 255, 0.65), 0 2px 12px rgba(255, 255, 255, 0.5)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  {t('Current color', '当前颜色')}
                  <button
                    type="button"
                    className="h-9 rounded-full border border-current/40 px-3 hover:border-current"
                    aria-pressed={texture}
                    onClick={() => setTexture(!texture)}
                  >
                    {texture ? t('Solid color', '恢复纯色') : t('Water effect', '预览水纹')}
                  </button>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <p className="uppercase font-mono text-[clamp(28px,3.4vw,42px)] font-medium leading-none tracking-[0.02em]">
                    {hex}
                  </p>
                  <p className="font-mono text-[10px] font-medium leading-relaxed opacity-95">
                    H {Math.round(hsl.h)}° / S {Math.round(hsl.s * 100)}% / L{' '}
                    {Math.round(hsl.l * 100)}%
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 py-1">
                <span className="font-mono text-[10px] text-faint">#</span>
                <input
                  value={hexDraft.replace(/^#/, '')}
                  onChange={(event) => applyHex(event.target.value)}
                  onBlur={() => setHexDraft(hex)}
                  aria-label={t('HEX color value', 'HEX 颜色值')}
                  spellCheck={false}
                  className="h-9 w-[92px] bg-transparent font-mono text-[12px] uppercase text-ink outline-none"
                />
              </label>
              <input
                type="color"
                value={hex.toLowerCase()}
                onChange={(event) => {
                  const next = hexToHsl(event.target.value);
                  if (next) setHsl(next);
                }}
                aria-label={t('Pick a color', '选择颜色')}
                className="size-10 cursor-pointer rounded-xl border border-line bg-surface p-1"
              />
              <span className="text-[10.5px] leading-relaxed text-faint">
                {t('Drag the plane or hue wheel too.', '也可以直接拖动颜色分布图和色相环。')}
              </span>
            </div>

            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="flex items-center justify-between text-xs text-muted">
                  <span>{t('Hue', '色相')}</span>
                  <span className="font-mono text-faint">{Math.round(hsl.h)}°</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={Math.round(hsl.h)}
                  onChange={(event) => updateHsl({ h: Number(event.target.value) })}
                  aria-label={t('Hue', '色相')}
                  className="mt-1.5 h-9 w-full"
                  style={{ accentColor: hex }}
                />
              </label>
              <label className="block">
                <span className="flex items-center justify-between text-xs text-muted">
                  <span>{t('Saturation', '饱和度')}</span>
                  <span className="font-mono text-faint">{Math.round(hsl.s * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(hsl.s * 100)}
                  onChange={(event) => updateHsl({ s: Number(event.target.value) / 100 })}
                  aria-label={t('Saturation', '饱和度')}
                  className="mt-1.5 h-9 w-full"
                  style={{ accentColor: hex }}
                />
              </label>
              <label className="block">
                <span className="flex items-center justify-between text-xs text-muted">
                  <span>{t('Lightness', '明度')}</span>
                  <span className="font-mono text-faint">{Math.round(hsl.l * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(hsl.l * 100)}
                  onChange={(event) => updateHsl({ l: Number(event.target.value) / 100 })}
                  aria-label={t('Lightness', '明度')}
                  className="mt-1.5 h-9 w-full"
                  style={{ accentColor: hex }}
                />
              </label>
            </div>
          </div>

          <div className="min-w-0 border-t border-line p-4 sm:p-5 lg:border-l lg:border-t-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-medium text-ink">{t('Color formats', '颜色格式')}</h2>
              <span className="font-mono text-[9px] text-faint">8</span>
            </div>
            <div className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {FORMAT_LABELS.map(([key, label]) => {
                const value = formats[key];
                return (
                  <div key={key} className="flex items-center gap-2 px-3 py-2">
                    <span className="w-14 shrink-0 font-mono text-[11px] text-faint">{label}</span>
                    <code className="min-w-0 flex-1 wrap-anywhere font-mono text-[13px] text-ink-soft">
                      {value}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copy(label, value)}
                      aria-label={t(`Copy ${label}`, `复制 ${label}`)}
                      className="flex size-9 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-sunken hover:text-ink"
                    >
                      {copied === label ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-faint">
              {t(
                'CIELAB / CIELCH use D65 white. CMYK is a simple conversion, not a print profile.',
                'CIELAB / CIELCH 使用 D65 白点；CMYK 为简单换算，不代表印刷配置文件。',
              )}
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-[13px] font-medium text-ink">
              {t('Color visualization', '颜色可视化')}
            </h2>
            <p className="mt-0.5 text-[10px] text-faint">
              {t(
                'The plane and the hue wheel update together as you adjust the color.',
                '调整颜色时，颜色分布图与色相环会同步更新。',
              )}
            </p>
          </div>
          <span className="font-mono text-[9px] text-faint">02</span>
        </div>

        <div className="grid md:grid-cols-2">
          <div className="flex min-w-0 items-center p-4 sm:p-5 md:border-r md:border-line">
            <ColorPlane hsl={hsl} onChange={setHsl} />
          </div>

          <div className="flex min-w-0 items-center justify-center border-t border-line p-4 sm:p-5 md:border-t-0">
            <HueWheel
              hsl={hsl}
              onChangeHue={(hue) => updateHsl({ h: normalizeHue(hue) })}
              centerTop={`H ${Math.round(hsl.h)}°`}
              centerBottom={`${Math.round(hsl.s * 100)}% S`}
              ariaLabel={t('Interactive hue wheel', '可交互色相环')}
            />
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-[13px] font-medium text-ink">
              {t('Harmony positions & schemes', '配色位置与方案')}
            </h2>
            <p className="mt-0.5 text-[10px] text-faint">
              {t(
                'Select a scheme to place it on the hue wheel. Click any swatch to copy its HEX value.',
                '选择方案查看色相环位置；点击任一色块可复制其 HEX 值。',
              )}
            </p>
          </div>
          <span className="font-mono text-[9px] text-faint">05</span>
        </div>

        <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(280px,0.72fr)_minmax(0,1.28fr)] lg:gap-0">
          <div className="flex min-w-0 flex-col border-b border-line pb-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-5">
            <div className="flex flex-1 items-center justify-center py-2">
              <HueWheel
                hsl={hsl}
                markers={harmonyMarkers}
                centerTop={t(HARMONY_SHORT[selectedHarmony][0], HARMONY_SHORT[selectedHarmony][1])}
                centerBottom={t(`${harmonyMarkers.length} colors`, `${harmonyMarkers.length} 色`)}
                ariaLabel={t(
                  'Harmony scheme positions on the hue wheel',
                  '配色方案在色相环上的位置',
                )}
                showConnections
              />
            </div>
            <p className="text-center text-[9px] text-faint">
              {t('Current scheme', '当前方案')} / {t(harmony.label[0], harmony.label[1])}
            </p>
          </div>

          <div className="flex min-w-0 flex-col lg:pl-5">
            <div className="grid flex-1 auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {HARMONIES.map((item) => {
                const swatches = swatchHexes(hsl, item.id);
                const active = selectedHarmony === item.id;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex h-full min-w-0 flex-col rounded-xl border p-3 transition-colors',
                      item.id === 'same' && 'sm:col-span-2',
                      active
                        ? 'border-accent/55 bg-accent-soft/35'
                        : 'border-line bg-surface hover:border-line-strong',
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedHarmony(item.id)}
                      className="block w-full text-left"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-medium text-ink">
                          {t(item.label[0], item.label[1])}
                        </span>
                        {active ? <CheckIcon size={12} className="text-accent" /> : null}
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-relaxed text-faint">
                        {t(item.description[0], item.description[1])}
                      </span>
                    </button>
                    <div className="mt-3 grid min-h-[84px] flex-1 auto-cols-fr grid-flow-col gap-1.5">
                      {swatches.map((swatch) => (
                        <button
                          key={`${item.id}-${swatch}`}
                          type="button"
                          title={swatch}
                          aria-label={t(`Copy ${swatch}`, `复制 ${swatch}`)}
                          onClick={() => void copySwatch(swatch)}
                          className="relative flex min-h-11 w-full items-start justify-start overflow-hidden rounded-md border border-black/10 transition-[filter] hover:brightness-105"
                          style={{ backgroundColor: swatch, color: readableInk(swatch) }}
                        >
                          <span
                            className="pointer-events-none absolute left-1.5 top-1.5 font-mono text-[10.5px] leading-none tracking-tight"
                            style={{
                              writingMode: 'vertical-rl',
                            }}
                          >
                            {swatch}
                          </span>
                          {copiedSwatch === swatch ? (
                            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                              <CheckIcon size={14} />
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <Guide title={t('How to use', '使用说明')}>
        <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-muted">
          {[
            t(
              'Enter a HEX value, use the native color picker, drag the saturation/lightness plane, or rotate the hue wheel.',
              '可输入 HEX 值、使用系统取色器、拖动饱和度/明度分布图，或旋转色相环。',
            ),
            t(
              'All eight formats update together; use the copy button next to any format.',
              '八种颜色格式会同步更新；每行右侧都有复制按钮。',
            ),
            t(
              'The schemes show same-hue shades, complementary, split-complementary, triadic and square palettes. Click a swatch to copy its HEX value.',
              '配色方案包含同色相色系、互补色、分裂互补色、三角对立色和正方形配色；点击色块可复制其 HEX 值。',
            ),
          ].map((line) => (
            <li key={line} className="flex gap-2">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </Guide>
    </div>
  );
}
