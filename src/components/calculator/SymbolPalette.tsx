import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDownIcon } from '../icons';
import { StaticMath } from './StaticMath';
import { t } from '../../lib/i18n';

type Copy = readonly [english: string, chinese: string];

interface PaletteOption {
  id: string;
  display: string;
  insert: string;
  label: Copy;
}

interface PaletteEntry {
  id: string;
  /** LaTeX rendered inside the square button. */
  display?: string;
  /** Direct insert action. Mutually exclusive with options. */
  insert?: string;
  label: Copy;
  /** When present, clicking the button opens this secondary menu. */
  options?: PaletteOption[];
}

function option(id: string, display: string, insert: string, label: Copy): PaletteOption {
  return { id, display, insert, label };
}

const ITEMS: PaletteEntry[] = [
  {
    id: 'fraction',
    display: String.raw`\frac{a}{b}`,
    insert: String.raw`\frac{\placeholder{}}{\placeholder{}}`,
    label: ['Fraction', '分数'],
  },
  {
    id: 'power',
    display: String.raw`a^{b}`,
    label: ['Powers', '次方'],
    options: [
      option('square', 'a^{2}', '^{2}', ['Square', '平方']),
      option('cube', 'a^{3}', '^{3}', ['Cube', '立方']),
      option('nth-power', 'a^{n}', '^{\\placeholder{}}', ['Custom power', '任意次方']),
    ],
  },
  {
    id: 'roots',
    display: String.raw`\sqrt{a}`,
    label: ['Roots', '根号'],
    options: [
      option('sqrt', String.raw`\sqrt{a}`, String.raw`\sqrt{\placeholder{}}`, [
        'Square root',
        '平方根',
      ]),
      option('cbrt', String.raw`\sqrt[3]{a}`, String.raw`\sqrt[3]{\placeholder{}}`, [
        'Cube root',
        '立方根',
      ]),
      option(
        'nth-root',
        String.raw`\sqrt[n]{a}`,
        String.raw`\sqrt[\placeholder{}]{\placeholder{}}`,
        ['Nth root', 'n 次方根'],
      ),
    ],
  },
  {
    id: 'absolute',
    display: String.raw`|a|`,
    insert: String.raw`\left|\placeholder{}\right|`,
    label: ['Absolute value', '绝对值'],
  },
  {
    id: 'factorial',
    display: 'n!',
    insert: '!',
    label: ['Factorial', '阶乘'],
  },
  {
    id: 'parentheses',
    display: String.raw`(a)`,
    insert: String.raw`\left(\placeholder{}\right)`,
    label: ['Parentheses', '括号'],
  },
  {
    id: 'pi',
    display: String.raw`\pi`,
    insert: String.raw`\pi`,
    label: ['Pi', '圆周率'],
  },
  {
    id: 'e',
    display: 'e',
    insert: 'e',
    label: ['Euler number', '自然常数'],
  },
  {
    id: 'i',
    display: 'i',
    insert: 'i',
    label: ['Imaginary unit', '虚数单位'],
  },
  {
    id: 'infinity',
    display: String.raw`\infty`,
    insert: String.raw`\infty`,
    label: ['Infinity', '无穷大'],
  },
  {
    id: 'trig',
    display: String.raw`\sin`,
    label: ['Trigonometric functions', '三角函数'],
    options: [
      option('sin', String.raw`\sin`, String.raw`\sin\left(\placeholder{}\right)`, [
        'Sine',
        '正弦',
      ]),
      option('cos', String.raw`\cos`, String.raw`\cos\left(\placeholder{}\right)`, [
        'Cosine',
        '余弦',
      ]),
      option('tan', String.raw`\tan`, String.raw`\tan\left(\placeholder{}\right)`, [
        'Tangent',
        '正切',
      ]),
      option('cot', String.raw`\cot`, String.raw`\cot\left(\placeholder{}\right)`, [
        'Cotangent',
        '余切',
      ]),
      option('sec', String.raw`\sec`, String.raw`\sec\left(\placeholder{}\right)`, [
        'Secant',
        '正割',
      ]),
      option('csc', String.raw`\csc`, String.raw`\csc\left(\placeholder{}\right)`, [
        'Cosecant',
        '余割',
      ]),
    ],
  },
  {
    id: 'inverse-trig',
    display: String.raw`\sin^{-1}`,
    label: ['Inverse trigonometric functions', '反三角函数'],
    options: [
      option('arcsin', String.raw`\arcsin`, String.raw`\arcsin\left(\placeholder{}\right)`, [
        'Arcsine',
        '反正弦',
      ]),
      option('arccos', String.raw`\arccos`, String.raw`\arccos\left(\placeholder{}\right)`, [
        'Arccosine',
        '反余弦',
      ]),
      option('arctan', String.raw`\arctan`, String.raw`\arctan\left(\placeholder{}\right)`, [
        'Arctangent',
        '反正切',
      ]),
      option(
        'arccot',
        String.raw`\operatorname{arccot}`,
        String.raw`\operatorname{arccot}\left(\placeholder{}\right)`,
        ['Arccotangent', '反余切'],
      ),
    ],
  },
  {
    id: 'hyperbolic',
    display: String.raw`\sinh`,
    label: ['Hyperbolic functions', '双曲函数'],
    options: [
      option('sinh', String.raw`\sinh`, String.raw`\sinh\left(\placeholder{}\right)`, [
        'Hyperbolic sine',
        '双曲正弦',
      ]),
      option('cosh', String.raw`\cosh`, String.raw`\cosh\left(\placeholder{}\right)`, [
        'Hyperbolic cosine',
        '双曲余弦',
      ]),
      option('tanh', String.raw`\tanh`, String.raw`\tanh\left(\placeholder{}\right)`, [
        'Hyperbolic tangent',
        '双曲正切',
      ]),
      option('coth', String.raw`\coth`, String.raw`\coth\left(\placeholder{}\right)`, [
        'Hyperbolic cotangent',
        '双曲余切',
      ]),
      option(
        'sech',
        String.raw`\operatorname{sech}`,
        String.raw`\operatorname{sech}\left(\placeholder{}\right)`,
        ['Hyperbolic secant', '双曲正割'],
      ),
      option(
        'csch',
        String.raw`\operatorname{csch}`,
        String.raw`\operatorname{csch}\left(\placeholder{}\right)`,
        ['Hyperbolic cosecant', '双曲余割'],
      ),
    ],
  },
  {
    id: 'log',
    display: String.raw`\log`,
    label: ['Logarithms', '对数'],
    options: [
      option('ln', String.raw`\ln`, String.raw`\ln\left(\placeholder{}\right)`, [
        'Natural logarithm',
        '自然对数',
      ]),
      option('log10', String.raw`\log`, String.raw`\log\left(\placeholder{}\right)`, [
        'Common logarithm',
        '常用对数',
      ]),
      option(
        'log-base',
        String.raw`\log_{b}`,
        String.raw`\log_{\placeholder{}}\left(\placeholder{}\right)`,
        ['Logarithm with base', '任意底数对数'],
      ),
    ],
  },
  {
    id: 'angle',
    label: ['Angle unit', '角度单位'],
  },
  {
    id: 'derivative',
    display: String.raw`\frac{d}{dx}`,
    insert: String.raw`\frac{d}{dx}\left(\placeholder{}\right)`,
    label: ['Derivative', '导数'],
  },
  {
    id: 'integral',
    display: String.raw`\int`,
    label: ['Integrals', '积分'],
    options: [
      option('indefinite-integral', String.raw`\int`, String.raw`\int\placeholder{}\,\mathrm{d}x`, [
        'Indefinite integral',
        '不定积分',
      ]),
      option(
        'definite-integral',
        String.raw`\int_{a}^{b}`,
        String.raw`\int_{\placeholder{}}^{\placeholder{}}\placeholder{}\,\mathrm{d}x`,
        ['Definite integral', '定积分'],
      ),
    ],
  },
  {
    id: 'sum',
    display: String.raw`\sum`,
    insert: String.raw`\sum_{i=1}^{n}\placeholder{}`,
    label: ['Sum', '求和'],
  },
  {
    id: 'product',
    display: String.raw`\prod`,
    insert: String.raw`\prod_{i=1}^{n}\placeholder{}`,
    label: ['Product', '连乘'],
  },
  {
    id: 'limit',
    display: String.raw`\lim`,
    insert: String.raw`\lim_{x\to\placeholder{}}\placeholder{}`,
    label: ['Limit', '极限'],
  },
];

const OPERATOR_ITEMS: PaletteEntry[] = [
  { id: 'plus', display: '+', insert: '+', label: ['Add', '加'] },
  { id: 'minus', display: '−', insert: '-', label: ['Subtract', '减'] },
  {
    id: 'multiply',
    display: String.raw`\times`,
    insert: String.raw`\times`,
    label: ['Multiply', '乘'],
  },
  { id: 'divide', display: String.raw`\div`, insert: String.raw`\div`, label: ['Divide', '除'] },
  { id: 'equals', display: '=', insert: '=', label: ['Equals', '等号'] },
];

const ITEM_BY_ID = new Map(ITEMS.map((item) => [item.id, item]));

/**
 * Five rows, five columns. Row one is the operator capsule row; rows two to
 * four are compact rectangles; the final row keeps the larger square keys.
 * The RAD/DEG switch shares the larger final row so both halves stay at least
 * 36 × 36 px even at 320 px viewport width.
 */
const ORDERED_ITEMS: PaletteEntry[] = [
  'limit',
  'power',
  'roots',
  'absolute',
  'factorial',
  'parentheses',
  'pi',
  'e',
  'i',
  'infinity',
  'trig',
  'inverse-trig',
  'hyperbolic',
  'log',
  'derivative',
  'fraction',
  'integral',
  'sum',
  'product',
  'angle',
]
  .map((id) => ITEM_BY_ID.get(id))
  .filter((item): item is PaletteEntry => Boolean(item));

const ALL_ITEMS: PaletteEntry[] = [...OPERATOR_ITEMS, ...ORDERED_ITEMS];

interface PaletteButtonProps {
  entry: PaletteEntry;
  active: boolean;
  shapeClass: string;
  angleMode: 'rad' | 'deg';
  onInsert: (latex: string) => void;
  onOpenGroup: (id: string, anchor: DOMRect, trigger: HTMLButtonElement) => void;
  onSetAngleMode: (mode: 'rad' | 'deg') => void;
}

function PaletteButton({
  entry,
  active,
  shapeClass,
  angleMode,
  onInsert,
  onOpenGroup,
  onSetAngleMode,
}: PaletteButtonProps) {
  const isAngle = entry.id === 'angle';
  if (isAngle) {
    return (
      <div
        role="group"
        aria-label={t('Angle unit', '角度单位')}
        className={`flex w-full items-center justify-center bg-surface p-1 ${shapeClass}`}
      >
        <div className="flex h-full w-full min-w-0 flex-col gap-0.5">
          {(['rad', 'deg'] as const).map((mode) => {
            const active = angleMode === mode;
            const label = mode === 'rad' ? t('Radians', '弧度') : t('Degrees', '角度');
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={active}
                aria-label={label}
                title={label}
                onClick={() => onSetAngleMode(mode)}
                style={{ outlineOffset: '-3px' }}
                className={`flex min-h-9 min-w-0 flex-1 items-center justify-center rounded-[6px] px-1 font-mono text-[10.5px] font-semibold tracking-[0.04em] transition-colors ${
                  active
                    ? 'bg-sunken text-ink shadow-sm'
                    : 'text-muted hover:bg-sunken/60 hover:text-ink'
                }`}
              >
                {mode === 'rad' ? 'RAD' : 'DEG'}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const label = t(entry.label[0], entry.label[1]);
  const hasOptions = Boolean(entry.options?.length);

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-haspopup={hasOptions ? 'menu' : undefined}
      aria-expanded={hasOptions ? active : undefined}
      onClick={(event) => {
        if (hasOptions) {
          onOpenGroup(entry.id, event.currentTarget.getBoundingClientRect(), event.currentTarget);
        } else if (entry.insert) onInsert(entry.insert);
      }}
      style={{ outlineOffset: '-3px' }}
      className={`relative flex min-w-0 items-center justify-center focus-visible:z-10 focus-visible:outline-offset-[-3px] bg-surface p-0.5 text-ink transition-colors hover:bg-sunken/50 active:translate-y-px ${
        active ? 'ring-1 ring-inset ring-accent/60' : ''
      } ${shapeClass}`}
    >
      {entry.display ? (
        <StaticMath latex={entry.display} decorative className="text-[clamp(14px,1.6vw,16px)]" />
      ) : null}
      {hasOptions ? (
        <ChevronDownIcon size={9} className="absolute bottom-0.5 right-1 text-faint" />
      ) : null}
    </button>
  );
}

interface SymbolPaletteProps {
  angleMode: 'rad' | 'deg';
  onInsert: (latex: string) => void;
  onSetAngleMode: (mode: 'rad' | 'deg') => void;
}

export function SymbolPalette({ angleMode, onInsert, onSetAngleMode }: SymbolPaletteProps) {
  const [openGroup, setOpenGroup] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const focusPendingRef = useRef(false);
  const activeEntry = openGroup ? ITEM_BY_ID.get(openGroup.id) : undefined;

  const closeMenu = useCallback((restoreFocus: boolean) => {
    focusPendingRef.current = false;
    setOpenGroup(null);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  const handleGroup = (id: string, anchor: DOMRect, trigger: HTMLButtonElement) => {
    if (openGroup?.id === id) {
      setOpenGroup(null);
      return;
    }
    triggerRef.current = trigger;
    focusPendingRef.current = true;
    setMenuStyle({ visibility: 'hidden' });
    setOpenGroup({ id, anchor });
  };

  const insertOption = (latex: string) => {
    onInsert(latex);
    setOpenGroup(null);
  };

  useEffect(() => {
    if (!openGroup) return;
    const close = () => setOpenGroup(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openGroup]);

  // Keep the popup next to the trigger, flipping above it when there is no
  // room below. It is portalled to body so the card's overflow cannot clip it.
  useLayoutEffect(() => {
    if (!openGroup) return;
    const menu = menuRef.current;
    if (!menu) return;

    const positionMenu = () => {
      const margin = 12;
      const rect = menu.getBoundingClientRect();
      const viewportWidth = document.documentElement.clientWidth;
      const left = Math.min(
        Math.max(openGroup.anchor.left, margin),
        Math.max(margin, viewportWidth - rect.width - margin),
      );
      let top = openGroup.anchor.bottom + 8;
      if (top + rect.height > window.innerHeight - margin) {
        top = Math.max(margin, openGroup.anchor.top - rect.height - 8);
      }
      setMenuStyle({ left, top, visibility: 'visible' });
    };

    // Typeset math can finish measuring after the popup first mounts; observe
    // the popup so it never sticks out of the viewport.
    positionMenu();
    const observer = new ResizeObserver(positionMenu);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [openGroup]);

  // Focus the first item only once the popup is visible: a `visibility: hidden`
  // element cannot receive focus, so this runs after positionMenu has flipped
  // the style to visible.
  useLayoutEffect(() => {
    if (!openGroup || menuStyle.visibility !== 'visible' || !focusPendingRef.current) return;
    const menu = menuRef.current;
    if (!menu) return;
    focusPendingRef.current = false;
    // Keyboard and pointer users both land inside the menu; Escape or Tab
    // returns focus to the palette trigger.
    menu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true });
  }, [openGroup, menuStyle]);

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      closeMenu(true);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
      return;
    }
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number;
    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
    } else {
      nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
    }
    items[nextIndex]?.focus();
  };

  return (
    <div className="mt-2 rounded-xl bg-sunken p-1">
      <div
        role="group"
        aria-label={t('Symbol palette', '符号面板')}
        className="grid grid-cols-5 gap-px overflow-hidden rounded-xl border border-line bg-line"
      >
        {ALL_ITEMS.map((entry, index) => {
          const shapeClass = index < 5 ? 'h-10' : index < 20 ? 'h-[52px]' : 'h-[84px]';
          return (
            <PaletteButton
              key={entry.id}
              entry={entry}
              active={openGroup?.id === entry.id}
              shapeClass={shapeClass}
              angleMode={angleMode}
              onInsert={onInsert}
              onOpenGroup={handleGroup}
              onSetAngleMode={onSetAngleMode}
            />
          );
        })}
      </div>

      {openGroup && activeEntry?.options
        ? createPortal(
            <>
              <div
                className="fixed inset-0 z-40"
                aria-hidden="true"
                onPointerDown={() => closeMenu(false)}
              />
              <div
                ref={menuRef}
                role="menu"
                aria-label={t(activeEntry.label[0], activeEntry.label[1])}
                style={menuStyle}
                onKeyDown={handleMenuKeyDown}
                className="fixed z-50 flex max-w-[calc(100vw-24px)] flex-wrap items-center gap-1.5 rounded-2xl border border-line bg-surface p-2 shadow-float"
              >
                {activeEntry.options.map((item) => {
                  const labelText = t(item.label[0], item.label[1]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      title={labelText}
                      aria-label={labelText}
                      onClick={() => insertOption(item.insert)}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-surface px-3 text-ink transition-colors hover:border-line-strong hover:bg-sunken/70 active:translate-y-px"
                    >
                      <StaticMath latex={item.display} decorative className="text-[13px]" />
                    </button>
                  );
                })}
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
