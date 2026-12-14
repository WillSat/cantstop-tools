import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { MathFieldEditor, type MathFieldHandle } from '../calculator/MathFieldEditor';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  SpinnerIcon,
} from '../icons';
import { LATEX_CATEGORIES, type LatexCategoryId, type LatexSymbol } from '../../data/latexPalette';
import { t } from '../../lib/i18n';
import { cn, todayStamp, triggerDownload } from '../../lib/utils';

type EditorMode = 'visual' | 'code';

const DEFAULT_LATEX = String.raw`E = mc^2`;

interface MenuChoice {
  label: string;
  description: string;
  warning?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  label: string;
  icon: ReactNode;
  variant?: 'secondary' | 'primary';
  disabled?: boolean;
  choices: MenuChoice[];
}

function ActionMenu({ label, icon, variant = 'secondary', disabled, choices }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openedAtRef = useRef(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({ visibility: 'hidden' });
  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerButtonRef.current?.focus());
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const triggerRect = trigger.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const margin = 8;
    const left = Math.min(
      Math.max(margin, triggerRect.right - menuRect.width),
      Math.max(margin, window.innerWidth - menuRect.width - margin),
    );
    let top = triggerRect.bottom + 6;
    if (top + menuRect.height > window.innerHeight - margin) {
      top = Math.max(margin, triggerRect.top - menuRect.height - 6);
    }
    setMenuStyle({ left, top, visibility: 'visible' });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // Opening a menu can itself scroll the trigger into view (for example
    // during keyboard/AT navigation or a Playwright click). Ignore those
    // settle-time scroll events so the menu does not close before the user
    // can choose an item.
    const onScroll = () => {
      if (performance.now() - openedAtRef.current < 300) return;
      setOpen(false);
    };
    const close = () => setOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu(true);
    };
    const frame = window.requestAnimationFrame(() => {
      menuRef.current
        ?.querySelector<HTMLElement>('[role="menuitem"]')
        ?.focus({ preventScroll: true });
    });
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeMenu]);

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (event.key === 'ArrowDown') next = (index + 1) % items.length;
    else if (event.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else if (event.key === 'Tab') {
      closeMenu();
      return;
    } else {
      return;
    }
    event.preventDefault();
    items[next]?.focus({ preventScroll: true });
  };

  return (
    <>
      <div ref={triggerRef}>
        <Button
          ref={triggerButtonRef}
          size="sm"
          variant={variant}
          icon={icon}
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          className="gap-1.5"
          onClick={() =>
            setOpen((current) => {
              if (!current) openedAtRef.current = performance.now();
              return !current;
            })
          }
        >
          {label}
          <ChevronDownIcon size={11} className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </div>
      {open
        ? createPortal(
            <>
              <div
                className="fixed inset-0 z-40"
                aria-hidden="true"
                onPointerDown={() => setOpen(false)}
              />
              <div
                ref={menuRef}
                role="menu"
                aria-label={label}
                onKeyDown={onMenuKeyDown}
                style={menuStyle}
                className="fixed z-50 min-w-[220px] max-w-[290px] rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                {choices.map((choice) => (
                  <button
                    key={choice.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      closeMenu(true);
                      choice.onSelect();
                    }}
                    className="flex min-h-11 w-full flex-col items-start rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-sunken"
                  >
                    <span className="text-[11px] font-medium text-ink">{choice.label}</span>
                    <span
                      className={cn(
                        'mt-0.5 text-[9.5px] leading-snug',
                        choice.warning
                          ? 'flex items-start gap-1 rounded-md bg-warn/10 px-1.5 py-1 text-warn'
                          : 'text-faint',
                      )}
                    >
                      {choice.warning ? <AlertIcon size={10} className="mt-px shrink-0" /> : null}
                      {choice.description}
                    </span>
                  </button>
                ))}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}

export function LatexTool() {
  const toast = useToast();
  const visualRef = useRef<MathFieldHandle>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const [mode, setMode] = useState<EditorMode>('visual');
  const [latex, setLatex] = useState(DEFAULT_LATEX);
  const [category, setCategory] = useState<LatexCategoryId>('general');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(true);
  const [copied, setCopied] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);
  const renderId = useRef(0);
  // Preview follows the active theme; the exported SVG stays transparent with
  // black ink so it remains usable in documents.
  const previewSvg = useMemo(() => svg.replace('color:#000000', 'color:currentColor'), [svg]);

  useEffect(() => {
    const id = (renderId.current += 1);
    if (!latex.trim()) {
      setSvg('');
      setError(null);
      setIsRendering(false);
      return;
    }
    setIsRendering(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const { renderLatexToSvg } = await import('../../lib/latex');
          const result = renderLatexToSvg(latex);
          if (renderId.current !== id) return;
          setSvg(result.svg);
          setError(null);
        } catch {
          if (renderId.current !== id) return;
          setSvg('');
          setError(
            t(
              'Invalid LaTeX. Check the formula and try again.',
              'LaTeX 语法错误，请检查公式后重试。',
            ),
          );
        } finally {
          if (renderId.current === id) setIsRendering(false);
        }
      })();
    }, 140);
    return () => window.clearTimeout(timer);
  }, [latex]);

  const activeCategory =
    LATEX_CATEGORIES.find((item) => item.id === category) ?? LATEX_CATEGORIES[0];

  const insertText = (snippet: string) => {
    const textarea = codeRef.current;
    const start = textarea?.selectionStart ?? latex.length;
    const end = textarea?.selectionEnd ?? latex.length;
    const next = `${latex.slice(0, start)}${snippet}${latex.slice(end)}`;
    setLatex(next);
    return start + snippet.length;
  };

  const insertSnippet = (symbol: LatexSymbol) => {
    if (mode === 'visual') {
      visualRef.current?.insert(symbol.latex);
      return;
    }
    const caret = insertText(symbol.latex);
    window.requestAnimationFrame(() => {
      codeRef.current?.focus();
      codeRef.current?.setSelectionRange(caret, caret);
    });
  };

  const downloadDocx = async () => {
    if (!latex.trim() || docxBusy) return;
    setDocxBusy(true);
    try {
      const { latexToDocxBlob } = await import('../../lib/latexDocx');
      const blob = latexToDocxBlob(latex);
      triggerDownload(blob, `formula-${todayStamp()}.docx`);
      toast.push(
        t(
          'Word document downloaded with an editable equation.',
          '已下载包含可编辑公式的 Word 文档。',
        ),
        'success',
      );
    } catch {
      toast.push(
        t('Could not create the Word document for this formula.', '无法为这个公式生成 Word 文档。'),
        'error',
      );
    } finally {
      setDocxBusy(false);
    }
  };

  const copyMathml = async () => {
    const formula = latex.trim();
    if (!formula) return;
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard writing unavailable');
      }
      const { latexToMathML } = await import('../../lib/latex');
      const mathml = latexToMathML(formula);
      const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>${mathml}</body></html>`;
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([mathml], { type: 'text/plain' });
      const xmlBlob = new Blob([mathml], { type: 'application/mathml+xml' });
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
            'application/mathml+xml': xmlBlob,
          }),
        ]);
      } catch {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
      }
      toast.push(t('MathML copied to clipboard.', 'MathML 已复制到剪贴板。'), 'success');
    } catch {
      toast.push(
        t('Could not generate MathML for this formula.', '无法为这个公式生成 MathML。'),
        'error',
      );
    }
  };

  const copyLatex = async () => {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      toast.push(t('Could not copy the LaTeX code.', '无法复制 LaTeX 代码。'), 'error');
    }
  };

  const downloadSvg = () => {
    if (!svg) return;
    triggerDownload(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `formula-${todayStamp()}.svg`,
    );
    toast.push(t('Transparent SVG downloaded.', '透明 SVG 已下载。'), 'success');
  };

  const rasterizeSvg = async (): Promise<{ blob: Blob; width: number; height: number } | null> => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const baseWidth = image.naturalWidth || 320;
      const baseHeight = image.naturalHeight || 120;
      const scale = Math.min(4, 8192 / Math.max(baseWidth, baseHeight));
      const width = Math.max(1, Math.round(baseWidth * scale));
      const height = Math.max(1, Math.round(baseHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((value) => resolve(value), 'image/png');
      });
      return blob ? { blob, width, height } : null;
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const copyPng = async () => {
    if (!svg || pngBusy) return;
    setPngBusy(true);
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image writing unavailable');
      }
      const png = await rasterizeSvg();
      if (!png) throw new Error('PNG rendering failed');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png.blob })]);
      toast.push(
        t('High-resolution PNG copied to clipboard.', '高分辨率 PNG 已复制到剪贴板。'),
        'success',
      );
    } catch {
      toast.push(
        t(
          'Could not copy the PNG image. Try downloading it instead.',
          '无法复制 PNG 图片，请尝试“下载 PNG”。',
        ),
        'error',
      );
    } finally {
      setPngBusy(false);
    }
  };

  const downloadPng = async () => {
    if (!svg || pngBusy) return;
    setPngBusy(true);
    try {
      const png = await rasterizeSvg();
      if (!png) throw new Error('PNG rendering failed');
      triggerDownload(png.blob, `formula-${todayStamp()}-highres.png`);
      toast.push(t('High-resolution PNG downloaded.', '高分辨率 PNG 已下载。'), 'success');
    } catch {
      toast.push(t('Could not create the PNG image.', '无法生成 PNG 图片。'), 'error');
    } finally {
      setPngBusy(false);
    }
  };

  const copyVector = async () => {
    if (!svg) return;
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image writing unavailable');
      }
      // Copy vector data only. Do not add a PNG/HTML fallback here: the
      // destination should receive SVG or fail visibly, never silently paste
      // a rasterized copy.
      await navigator.clipboard.write([
        new ClipboardItem({
          'image/svg+xml': new Blob([svg], { type: 'image/svg+xml' }),
        }),
      ]);
      toast.push(t('SVG vector copied to clipboard.', 'SVG 矢量图已复制到剪贴板。'), 'success');
    } catch {
      toast.push(
        t(
          'Could not copy SVG to the clipboard. Download the SVG file instead.',
          '无法把 SVG 写入剪贴板，请改用“下载 SVG”。',
        ),
        'error',
      );
    }
  };

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <h2 className="text-[13px] font-medium text-ink">{t('Formula editor', '公式编辑')}</h2>
        </div>

        <div className="px-4 pt-3 sm:px-5">
          <div
            role="group"
            aria-label={t('Editor mode', '编辑模式')}
            className="inline-flex w-fit items-center gap-0.5 rounded-xl bg-sunken p-1"
          >
            {[
              { id: 'visual' as const, label: ['Visual', '可视化'] as const },
              { id: 'code' as const, label: ['LaTeX', 'LaTeX 代码'] as const },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={mode === item.id}
                onClick={() => setMode(item.id)}
                className={cn(
                  'h-9 rounded-lg px-3 text-[10.5px] font-medium transition-colors',
                  mode === item.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                )}
              >
                {t(item.label[0], item.label[1])}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          <div className="min-w-0">
            {mode === 'visual' ? (
              <div className="rounded-xl border border-line bg-surface px-3 py-2 focus-within:border-line-strong">
                <MathFieldEditor
                  ref={visualRef}
                  initialValue={latex}
                  ariaLabel={t('LaTeX formula visual editor', 'LaTeX 公式可视化编辑器')}
                  onChange={(value) => setLatex(value)}
                  onSubmit={() => undefined}
                  className="min-h-[72px]"
                />
              </div>
            ) : (
              <textarea
                ref={codeRef}
                value={latex}
                onChange={(event) => setLatex(event.target.value)}
                rows={7}
                spellCheck={false}
                aria-label={t('LaTeX source code', 'LaTeX 源码')}
                className="block w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5 font-mono text-[12px] leading-relaxed text-ink outline-none transition-colors focus:border-line-strong"
              />
            )}

            <div className="mt-4">
              <span className="text-[10.5px] font-medium text-muted">
                {t('Insert a symbol', '插入符号')}
              </span>

              <div
                role="tablist"
                aria-label={t('Symbol categories', '符号分类')}
                className="mt-2 flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl bg-sunken p-1"
              >
                {LATEX_CATEGORIES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={category === item.id}
                    onClick={() => setCategory(item.id)}
                    className={cn(
                      'h-9 rounded-lg px-2.5 text-[10.5px] transition-colors',
                      category === item.id
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    {t(item.label[0], item.label[1])}
                  </button>
                ))}
              </div>

              <div
                className="mt-2 flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl bg-sunken p-1"
                role="tabpanel"
              >
                {activeCategory.symbols.map((symbol) => (
                  <button
                    key={`${activeCategory.id}-${symbol.label}-${symbol.latex}`}
                    type="button"
                    title={symbol.latex}
                    onClick={() => insertSnippet(symbol)}
                    className="h-9 min-w-9 rounded-md border border-line bg-surface px-2 text-[11px] leading-none text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken hover:text-ink"
                  >
                    {symbol.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <div className="checkerboard relative flex min-h-[210px] flex-1 items-center justify-center overflow-auto rounded-xl border border-line p-5 text-ink">
              {isRendering ? (
                <SpinnerIcon size={20} className="text-accent" />
              ) : svg ? (
                <div
                  className="max-w-full [&_svg]:mx-auto [&_svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: previewSvg }}
                />
              ) : error ? (
                <p className="max-w-[280px] text-center text-[10.5px] leading-relaxed text-danger">
                  {error}
                </p>
              ) : (
                <p className="text-[10.5px] text-faint">
                  {t('Type or insert a formula to preview it.', '输入或插入公式后即可预览。')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-2">
            <Button
              size="sm"
              variant="secondary"
              icon={copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              onClick={() => void copyLatex()}
            >
              {copied ? t('Copied', '已复制') : t('Copy LaTeX code', '复制 LaTeX 代码')}
            </Button>
            <ActionMenu
              label={t('Copy to clipboard', '复制到剪贴板')}
              icon={<CopyIcon size={13} />}
              disabled={!svg || isRendering || pngBusy}
              choices={[
                {
                  label: t('SVG vector', 'SVG 矢量图'),
                  description: t(
                    'Some apps cannot read SVG data directly from the clipboard. Download the SVG and paste it as a file instead.',
                    '某些应用可能不支持直接从剪贴板获取 SVG 数据，请改用下载 SVG 后通过文件的形式进行粘贴',
                  ),
                  warning: true,
                  onSelect: () => void copyVector(),
                },
                {
                  label: t('MathML', 'MathML'),
                  description: t(
                    'XML math markup for compatible apps',
                    '用于兼容应用的 XML 数学标记',
                  ),
                  onSelect: () => void copyMathml(),
                },
                {
                  label: t('PNG image (4×)', 'PNG 图片（4×）'),
                  description: t('High-resolution transparent image', '高分辨率透明图片'),
                  onSelect: () => void copyPng(),
                },
              ]}
            />
            <ActionMenu
              label={t('Download', '下载')}
              icon={<DownloadIcon size={13} />}
              variant="primary"
              disabled={!svg || isRendering || pngBusy || docxBusy}
              choices={[
                {
                  label: t('SVG vector file', 'SVG 矢量文件'),
                  description: t('Editable and losslessly scalable', '可编辑、可无损缩放'),
                  onSelect: downloadSvg,
                },
                {
                  label: t('PNG image (4×)', 'PNG 图片（4×）'),
                  description: t('High-resolution transparent image', '高分辨率透明图片'),
                  onSelect: () => void downloadPng(),
                },
                {
                  label: t('Word document (.docx)', 'Word 文档（.docx）'),
                  description: t('Editable native Word equation', 'Word 中可编辑的原生公式'),
                  onSelect: () => void downloadDocx(),
                },
              ]}
            />
          </div>
        </div>
      </section>

      <section className="rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
        <h2 className="text-[13px] font-medium text-ink">{t('How to use', '使用说明')}</h2>
        <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted">
          {[
            t(
              'Use the visual field to typeset a formula, or switch to LaTeX and type the source directly.',
              '可以在可视化输入框中排版公式，也可以切换到 LaTeX 直接输入源码。',
            ),
            t(
              'The insert buttons are grouped into seven categories and ordered by common usage. Each button inserts its LaTeX at the caret.',
              '插入按钮分为七个类别，并按常用程度排列；点击会在光标处插入对应 LaTeX。',
            ),
            t(
              'Copy the LaTeX source, or copy the formula as SVG, MathML or PNG from the clipboard menu; the download menu saves SVG, PNG or a DOCX file.',
              '可复制 LaTeX 源码，也可通过剪贴板菜单复制 SVG、MathML 或 PNG；下载菜单可保存 SVG、PNG 或 DOCX 文件。',
            ),
            t(
              'Download a Word document (.docx) to get the formula as a native, editable Word equation.',
              '下载 Word 文档（.docx），即可得到 Word 中可编辑的原生公式。',
            ),
          ].map((line) => (
            <li key={line} className="flex gap-2">
              <span className="mt-[7px] size-1 shrink-0 rounded-full bg-faint" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
