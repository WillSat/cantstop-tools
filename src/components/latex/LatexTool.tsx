import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { MathFieldEditor, type MathFieldHandle } from '../calculator/MathFieldEditor';
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  SpinnerIcon,
} from '../icons';
import {
  LATEX_CATEGORIES,
  type LatexCategoryId,
  type LatexSymbol,
} from '../../data/latexPalette';
import { t } from '../../lib/i18n';
import { cn, todayStamp, triggerDownload } from '../../lib/utils';

type EditorMode = 'visual' | 'code';

const DEFAULT_LATEX = String.raw`E = mc^2`;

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
  const [svgCopied, setSvgCopied] = useState(false);
  const renderId = useRef(0);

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

  const copyVector = async () => {
    if (!svg) return;
    const svgBlob = new Blob([svg], { type: 'image/svg+xml' });
    const htmlBlob = new Blob([svg], { type: 'text/html' });
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        throw new Error('Clipboard image writing unavailable');
      }
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'image/svg+xml': svgBlob,
          }),
        ]);
      } catch {
        // Some browsers reject unsupported clipboard MIME types as a whole.
        // The HTML representation still carries the inline SVG vector.
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': htmlBlob })]);
      }
      setSvgCopied(true);
      window.setTimeout(() => setSvgCopied(false), 1400);
      toast.push(t('Vector image copied to clipboard.', '矢量图已复制到剪贴板。'), 'success');
    } catch {
      toast.push(
        t(
          'Could not copy the vector image. Download the SVG instead.',
          '无法复制矢量图，请改用“下载 SVG”。',
        ),
        'error',
      );
    }
  };

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-[13px] font-medium text-ink">{t('Formula editor', '公式编辑')}</h2>
            <p className="mt-0.5 text-[10px] text-faint">
              {t(
                'Typeset visually or edit the LaTeX code directly.',
                '可视化排版，或直接编辑 LaTeX 代码。',
              )}
            </p>
          </div>
        </div>

        <div className="px-4 pt-3 sm:px-5">
          <div
            role="group"
            aria-label={t('Editor mode', '编辑模式')}
            className="inline-flex w-fit items-center gap-0.5 rounded-xl bg-sunken p-1"
          >
            {([
              { id: 'visual' as const, label: ['Visual', '可视化'] as const },
              { id: 'code' as const, label: ['LaTeX', 'LaTeX 代码'] as const },
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={mode === item.id}
                onClick={() => setMode(item.id)}
                className={cn(
                  'h-7 rounded-lg px-3 text-[10px] font-medium transition-colors',
                  mode === item.id
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-muted hover:text-ink',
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
                      'h-7 rounded-lg px-2.5 text-[10px] transition-colors',
                      category === item.id
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-muted hover:text-ink',
                    )}
                  >
                    {t(item.label[0], item.label[1])}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex w-fit max-w-full flex-wrap gap-0.5 rounded-xl bg-sunken p-1" role="tabpanel">
                {activeCategory.symbols.map((symbol) => (
                  <button
                    key={`${activeCategory.id}-${symbol.label}-${symbol.latex}`}
                    type="button"
                    title={symbol.latex}
                    onClick={() => insertSnippet(symbol)}
                    className="h-7 min-w-7 rounded-md border border-line bg-surface px-1.5 text-[10.5px] leading-none text-ink-soft transition-colors hover:border-line-strong hover:bg-sunken hover:text-ink"
                  >
                    {symbol.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <div className="relative flex min-h-[210px] items-center justify-center overflow-auto rounded-xl border border-line bg-white p-5">
              {isRendering ? (
                <SpinnerIcon size={20} className="text-accent" />
              ) : svg ? (
                <div
                  className="max-w-full [&_svg]:mx-auto [&_svg]:max-w-full"
                  dangerouslySetInnerHTML={{ __html: svg }}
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
              {copied ? t('Copied', '已复制') : t('Copy LaTeX', '复制 LaTeX')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={svgCopied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              disabled={!svg || isRendering}
              onClick={() => void copyVector()}
            >
              {svgCopied ? t('Copied', '已复制') : t('Copy vector', '复制矢量图')}
            </Button>
            <Button
              size="sm"
              icon={<DownloadIcon size={13} />}
              disabled={!svg || isRendering}
              onClick={downloadSvg}
            >
              {t('Download SVG', '下载 SVG')}
            </Button>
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
              'Download a standalone SVG or copy it to the clipboard as a vector image; its background is transparent.',
              '可下载独立 SVG，也可把矢量图复制到剪贴板；背景透明。',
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
