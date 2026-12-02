import { useCallback, useEffect, useRef, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { Button } from '../components/ui/Button';
import { MathFieldEditor, type MathFieldHandle } from '../components/calculator/MathFieldEditor';
import { SymbolPalette } from '../components/calculator/SymbolPalette';
import { ResultPanel } from '../components/calculator/ResultPanel';
import { CalculatorHelpTip } from '../components/calculator/CalculatorHelpTip';
import { CopyIcon } from '../components/icons';
import {
  calculate,
  looksLikeEquation,
  preloadCalculatorEngine,
  type CalculatorResult,
} from '../lib/calculator';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';

type Copy = readonly [english: string, chinese: string];

/** Let the computing state paint before the engine work starts. */
const RUN_DELAY_MS = 40;
/** Warm the symbolic-engine chunk after the route has painted. */
const ENGINE_WARMUP_DELAY_MS = 1200;

export function CalculatorPage() {
  const toast = useToast();
  const [latex, setLatex] = useState('');
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [angleMode, setAngleMode] = useState<'rad' | 'deg'>('rad');
  const fieldRef = useRef<MathFieldHandle>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const latexRef = useRef('');
  const runningRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const runTokenRef = useRef(0);
  const mountedRef = useRef(true);

  usePageMeta(
    t('Advanced Calculator · Cantstop Tools', '高级计算器 · Cantstop Tools'),
    t(
      'An advanced calculator with WYSIWYG formula editing, exact arithmetic, high-precision decimals and automatic equation solving. Everything runs locally in your browser.',
      '高级计算器：所见即所得的公式编辑、精确运算、高精度小数与自动方程求解，全部在浏览器本地完成。',
    ),
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Grow the LaTeX source with its content, up to a fixed height, then scroll.
  useEffect(() => {
    const field = sourceRef.current;
    if (!field) return;
    field.style.height = 'auto';
    const maxHeight = 160;
    const nextHeight = Math.min(field.scrollHeight, maxHeight);
    field.style.height = `${nextHeight}px`;
    field.style.overflowY = field.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [latex]);

  // Warm the symbolic engine after first paint. The route shell (typeset
  // editor, palette) must not wait on the Compute Engine chunk.
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (!cancelled) void preloadCalculatorEngine();
    };
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(handle);
      };
    }
    const handle = window.setTimeout(warm, ENGINE_WARMUP_DELAY_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, []);

  const cancelPendingRun = useCallback(() => {
    runTokenRef.current += 1;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (runningRef.current) {
      runningRef.current = false;
      setIsRunning(false);
    }
  }, []);

  const handleChange = useCallback(
    (next: string) => {
      latexRef.current = next;
      setLatex(next);
      // Edits invalidate any in-flight evaluation: never show a result for
      // a formula that is no longer in the editor.
      cancelPendingRun();
      setResult(null);
    },
    [cancelPendingRun],
  );

  const runWith = useCallback((value: string) => {
    if (!value.trim()) {
      fieldRef.current?.focus();
      return;
    }
    if (runningRef.current) return;
    const token = runTokenRef.current + 1;
    runTokenRef.current = token;
    runningRef.current = true;
    setIsRunning(true);
    setResult(null);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void calculate(value, angleMode)
        .then((outcome) => {
          if (!mountedRef.current || runTokenRef.current !== token) return;
          setResult(outcome);
          runningRef.current = false;
          setIsRunning(false);
        })
        .catch(() => {
          if (!mountedRef.current || runTokenRef.current !== token) return;
          setResult({ kind: 'error', code: 'internal' });
          runningRef.current = false;
          setIsRunning(false);
        });
    }, RUN_DELAY_MS);
  }, [angleMode]);

  const run = useCallback(() => runWith(latexRef.current), [runWith]);

  const applyLatexSource = useCallback(
    (next: string) => {
      handleChange(next);
      fieldRef.current?.setValue(next);
    },
    [handleChange],
  );

  const insert = useCallback((snippet: string) => {
    fieldRef.current?.insert(snippet);
  }, []);

  const clear = useCallback(() => {
    latexRef.current = '';
    setLatex('');
    cancelPendingRun();
    setResult(null);
    fieldRef.current?.clear();
  }, [cancelPendingRun]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [run]);

  const changeAngleMode = useCallback((mode: 'rad' | 'deg') => {
    setAngleMode(mode);
    cancelPendingRun();
    setResult(null);
  }, [cancelPendingRun]);

  const copy = useCallback(
    async (text: string, label: Copy) => {
      const ok = await copyText(text);
      const name = t(label[0], label[1]);
      toast.push(
        ok ? t(`Copied: ${name}`, `已复制：${name}`) : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
        ok ? 'success' : 'error',
      );
    },
    [toast],
  );

  const mode = looksLikeEquation(latex) ? 'solve' : 'evaluate';
  const canRun = latex.trim().length > 0;

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader
        title={t('Advanced Calculator', '高级计算器')}
        help={<CalculatorHelpTip />}
      />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="grid lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)]">
          <div className="flex min-w-0 flex-col">
            <div className="px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-medium text-ink">{t('Formula', '公式')}</h2>
              </div>

              <div className="relative mt-3 max-h-[220px] overflow-hidden rounded-xl border border-line bg-surface px-4 py-3 transition-colors focus-within:border-line-strong">
                <MathFieldEditor
                  ref={fieldRef}
                  ariaLabel={t('Formula input', '公式输入')}
                  onChange={handleChange}
                  onSubmit={run}
                />
                {latex.length === 0 ? (
                  <div className="pointer-events-none absolute inset-0 flex items-center px-4 text-[15px] text-faint">
                    {t('Type a formula, e.g. 2 + 3 × 4', '输入公式，例如 2 + 3 × 4')}
                  </div>
                ) : null}
              </div>

              <div className="mt-3 rounded-xl border border-line bg-sunken/35 focus-within:border-line-strong">
                <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
                  <label htmlFor="latex-source" className="mono-label">
                    {t('LaTeX source', 'LaTeX 源码')}
                  </label>
                  <button
                    type="button"
                    onClick={() => void copy(latexRef.current, ['LaTeX source', 'LaTeX 源码'])}
                    disabled={latex.trim().length === 0}
                    className="inline-flex h-6 items-center gap-1 rounded-full border border-line px-2 text-[9px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                  >
                    <CopyIcon size={10} />
                    {t('Copy', '复制')}
                  </button>
                </div>
                <textarea
                  ref={sourceRef}
                  id="latex-source"
                  value={latex}
                  onChange={(event) => applyLatexSource(event.target.value)}
                  rows={2}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder={String.raw`\frac{1}{2} + \sqrt{2}`}
                  aria-label={t('Editable LaTeX source', '可编辑的 LaTeX 源码')}
                  className="block w-full resize-none overflow-y-auto bg-transparent px-3 pb-2.5 pt-1 font-mono text-[10.5px] leading-relaxed text-muted caret-accent placeholder:text-faint focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-line px-4 py-3.5 sm:px-5">
              <span className="mono-label">{t('Insert', '插入')}</span>
              <SymbolPalette
                angleMode={angleMode}
                onInsert={insert}
                onSetAngleMode={changeAngleMode}
              />
            </div>

            <div className="border-t border-line px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={run}
                  loading={isRunning}
                  disabled={!canRun}
                  className="min-w-[136px]"
                >
                  {mode === 'solve' ? t('Solve equation', '求解方程') : t('Evaluate', '计算')}
                </Button>
                <Button variant="secondary" onClick={clear} disabled={latex.length === 0 && !result}>
                  {t('Clear', '清空')}
                </Button>              </div>
            </div>
          </div>

          <ResultPanel
            className="border-t border-line lg:border-l lg:border-t-0"
            result={result}
            isRunning={isRunning}
            hasInput={latex.trim().length > 0}
            onCopy={(text, label) => void copy(text, label)}
          />
        </div>
      </section>
    </div>
  );
}
