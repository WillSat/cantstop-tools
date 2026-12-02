import { useEffect, useId, useRef, useState } from 'react';
import { InfoIcon } from '../icons';
import { t } from '../../lib/i18n';

/**
 * Small, high-contrast help affordance beside the calculator title.
 * Hover and keyboard focus open it; tapping pins it open on touch screens,
 * where hover is not available. Tapping outside or pressing Escape closes it.
 */
export function CalculatorHelpTip() {
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const open = hovered || pinned;

  useEffect(() => {
    if (!pinned) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setPinned(false);
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [pinned]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={(event) => {
        setHovered(false);
        // Keep a tap-opened tooltip alive until the user taps elsewhere.
        if (event.pointerType !== 'touch') setPinned(false);
      }}
    >
      <button
        type="button"
        aria-label={t('Calculator help', '计算器使用帮助')}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => setPinned(true)}
        onFocus={() => setHovered(true)}
        onBlur={() => {
          setHovered(false);
          setPinned(false);
        }}
        className="flex size-7 items-center justify-center rounded-full border border-accent/50 bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-accent-contrast focus-visible:bg-accent focus-visible:text-accent-contrast"
      >
        <InfoIcon size={14} />
      </button>

      {open ? (
        <div
          id={tooltipId}
          role="tooltip"
          className="fixed inset-x-4 bottom-4 z-50 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-left shadow-float sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-full sm:mt-2.5 sm:max-h-none sm:w-[19rem] sm:-translate-x-1/2"
        >
          <p className="text-[12px] font-medium text-ink">{t('Quick guide', '使用提示')}</p>
          <ul className="mt-2.5 space-y-1.5 text-[11px] leading-relaxed text-muted">
            <li>
              {t(
                'Type or paste a formula, or insert from the palette.',
                '输入或粘贴公式，也可以使用符号面板插入。',
              )}
            </li>
            <li>
              {t(
                'Press Enter or ⌘/Ctrl + Enter to calculate; equations with = are solved for their single unknown.',
                '按回车或 ⌘ / Ctrl + Enter 计算；包含 = 的等式会自动求解唯一未知数。',
              )}
            </li>
            <li>
              {t(
                'Use RAD / DEG in the palette to switch trigonometric angle units.',
                '使用符号面板中的 RAD / DEG 切换三角函数的角度单位。',
              )}
            </li>
            <li>
              {t(
                'Results prefer an exact form, then a high-precision decimal.',
                '结果会优先显示精确形式，并尽可能显示高精度小数。',
              )}
            </li>
            <li>
              {t(
                'Trigonometric equations return principal solutions; integrals and derivatives are symbolic where possible.',
                '三角方程返回主值解；积分与导数会尽可能进行符号计算。',
              )}
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
