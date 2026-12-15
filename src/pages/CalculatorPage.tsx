import { useCallback, useEffect, useRef, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { Button } from '../components/ui/Button';
import { MathFieldEditor, type MathFieldHandle } from '../components/calculator/MathFieldEditor';
import { SymbolPalette } from '../components/calculator/SymbolPalette';
import { ResultPanel } from '../components/calculator/ResultPanel';
import { CalculatorGuide } from '../components/calculator/CalculatorGuide';
import { ChevronDownIcon, CopyIcon } from '../components/icons';
import {
  MAX_INPUT_LENGTH,
  calculate,
  getCalculatorEngineStatus,
  looksLikeEquation,
  preloadCalculatorEngine,
  type CalculatorEngineStatus,
  type CalculatorResult,
} from '../lib/calculator';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';

type Copy = readonly [english: string, chinese: string];

/** Let the computing state paint before the engine work starts. */
const RUN_DELAY_MS = 40;

export function CalculatorPage() {
  const toast = useToast();
  const [sourceOpen, setSourceOpen] = useState(false);
  const [latex, setLatex] = useState('');
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [engineStatus, setEngineStatus] = useState<CalculatorEngineStatus>(() =>
    getCalculatorEngineStatus(),
  );
  const [angleMode, setAngleMode] = useState<'rad' | 'deg'>('rad');
  const fieldRef = useRef<MathFieldHandle>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const latexRef = useRef('');
  const runningRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const runTokenRef = useRef(0);
  const mountedRef = useRef(true);

  usePageMeta(
    t('Advanced Calculator · Cantstop Tools', '高级计算 · Cantstop Tools'),
    t(
      'An advanced calculator with WYSIWYG formula editing, exact arithmetic, high-precision decimals and automatic equation solving. Everything runs locally in your browser.',
      '高级计算：所见即所得的公式编辑、精确运算、高精度小数与自动方程求解，全部在浏览器本地完成。',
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
    if (!field || !field.clientWidth) return;
    field.style.height = 'auto';
    const maxHeight = 160;
    const nextHeight = Math.min(field.scrollHeight, maxHeight);
    field.style.height = `${nextHeight}px`;
    field.style.overflowY = field.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [latex, sourceOpen]);

  /**
   * Warm the symbolic engine on the first user intent (pointer, keyboard,
   * focus, palette use or first evaluation). The route shell must not download
   * the multi-megabyte engine chunk on entry; `calculate()` still loads it on
   * demand if this warm-up has not finished yet.
   */
  const warmEngine = useCallback(() => {
    const current = getCalculatorEngineStatus();
    if (current === 'loading' || current === 'ready') return;
    setEngineStatus('loading');
    void preloadCalculatorEngine().then(() => {
      if (mountedRef.current) setEngineStatus(getCalculatorEngineStatus());
    });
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
      if (next.trim().length > 0) warmEngine();
      // Edits invalidate any in-flight evaluation: never show a result for
      // a formula that is no longer in the editor.
      cancelPendingRun();
      setResult(null);
    },
    [cancelPendingRun, warmEngine],
  );

  const runWith = useCallback(
    (value: string) => {
      if (!value.trim()) {
        fieldRef.current?.focus();
        return;
      }
      if (runningRef.current) return;
      warmEngine();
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
            setEngineStatus(getCalculatorEngineStatus());
          })
          .catch(() => {
            if (!mountedRef.current || runTokenRef.current !== token) return;
            setResult({ kind: 'error', code: 'internal' });
            runningRef.current = false;
            setIsRunning(false);
            setEngineStatus(getCalculatorEngineStatus());
          });
      }, RUN_DELAY_MS);
    },
    [angleMode, warmEngine],
  );

  const run = useCallback(() => runWith(latexRef.current), [runWith]);

  const applyLatexSource = useCallback(
    (next: string) => {
      handleChange(next);
      fieldRef.current?.setValue(next);
    },
    [handleChange],
  );

  const insert = useCallback(
    (snippet: string) => {
      warmEngine();
      fieldRef.current?.insert(snippet);
    },
    [warmEngine],
  );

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

  const changeAngleMode = useCallback(
    (mode: 'rad' | 'deg') => {
      setAngleMode(mode);
      cancelPendingRun();
      setResult(null);
    },
    [cancelPendingRun],
  );

  const copy = useCallback(
    async (text: string, label: Copy) => {
      const ok = await copyText(text);
      const name = t(label[0], label[1]);
      toast.push(
        ok
          ? t(`Copied: ${name}`, `已复制：${name}`)
          : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
        ok ? 'success' : 'error',
      );
    },
    [toast],
  );

  const trimmedLength = latex.trim().length;
  const tooLong = trimmedLength > MAX_INPUT_LENGTH;
  const mode = looksLikeEquation(latex) ? 'solve' : 'evaluate';
  const canRun = trimmedLength > 0 && !tooLong;
  const runHelp = tooLong
    ? t(
        `Formula is too long (max ${MAX_INPUT_LENGTH.toLocaleString('en-US')} characters).`,
        `公式过长（最多 ${MAX_INPUT_LENGTH.toLocaleString('en-US')} 个字符）。`,
      )
    : trimmedLength === 0
      ? t('Type a formula above to enable Evaluate or Solve.', '在上方输入公式后即可计算或求解。')
      : null;

  return (
    <div className="container-page pb-16 pt-4 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Advanced Calculator', '高级计算')} />

      <section
        className="mt-4 sm:mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
        onPointerDownCapture={warmEngine}
        onKeyDownCapture={warmEngine}
        onFocusCapture={warmEngine}
      >
        <div className="grid lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)]">
          <div className="flex min-w-0 flex-col">
            <div className="px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-medium text-ink">{t('Formula', '公式')}</h2>
                {!isRunning && engineStatus !== 'idle' && engineStatus !== 'ready' ? (
                  <span
                    role="status"
                    aria-live="polite"
                    className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-muted"
                  >
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full ${
                        engineStatus === 'loading' ? 'bg-accent pulse-dot' : 'bg-danger'
                      }`}
                    />
                    {engineStatus === 'loading'
                      ? t('Preparing engine…', '引擎准备中…')
                      : t('Engine failed to load', '引擎加载失败')}
                  </span>
                ) : null}
              </div>

              <div className="relative mt-3 max-h-[220px] overflow-hidden rounded-xl border border-line bg-surface px-4 py-3 transition-colors focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/15">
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
                <div className="flex items-center justify-between gap-2 px-3 py-1 sm:pt-2 sm:pb-0">
                  <button
                    type="button"
                    className="flex min-h-9 flex-1 items-center gap-2 text-xs text-muted sm:hidden"
                    aria-expanded={sourceOpen}
                    aria-controls="latex-source"
                    onClick={() => setSourceOpen(!sourceOpen)}
                  >
                    {t('LaTeX source', 'LaTeX 源码')}
                    <ChevronDownIcon size={14} className={sourceOpen ? 'rotate-180' : ''} />
                  </button>
                  <label htmlFor="latex-source" className="mono-label hidden sm:block">
                    {t('LaTeX source', 'LaTeX 源码')}
                  </label>
                  <button
                    type="button"
                    onClick={() => void copy(latexRef.current, ['LaTeX source', 'LaTeX 源码'])}
                    disabled={trimmedLength === 0}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                  >
                    <CopyIcon size={12} />
                    {t('Copy', '复制')}
                  </button>
                </div>
                <textarea
                  ref={sourceRef}
                  id="latex-source"
                  aria-label={t('LaTeX source', 'LaTeX 源码')}
                  value={latex}
                  onChange={(event) => applyLatexSource(event.target.value)}
                  rows={2}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  placeholder={String.raw`\frac{1}{2} + \sqrt{2}`}
                  className={`${sourceOpen ? 'block' : 'hidden sm:block'} w-full resize-none overflow-y-auto bg-transparent px-3 pb-2.5 pt-1 font-mono text-base sm:text-description leading-relaxed text-muted caret-accent placeholder:text-faint focus:outline-none`}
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
                  aria-describedby={runHelp ? 'calc-run-help' : undefined}
                >
                  {mode === 'solve' ? t('Solve equation', '求解方程') : t('Evaluate', '计算')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={clear}
                  disabled={latex.length === 0 && !result}
                >
                  {t('Clear', '清空')}
                </Button>
              </div>
              {runHelp ? (
                <p id="calc-run-help" className="mt-2.5 text-[11px] leading-relaxed text-muted">
                  {runHelp}
                </p>
              ) : null}
            </div>
          </div>

          <ResultPanel
            className="border-t border-line lg:border-l lg:border-t-0"
            result={result}
            isRunning={isRunning}
            hasInput={trimmedLength > 0}
            engineStatus={engineStatus}
            onCopy={(text, label) => void copy(text, label)}
          />
        </div>
      </section>

      <CalculatorGuide />
    </div>
  );
}
