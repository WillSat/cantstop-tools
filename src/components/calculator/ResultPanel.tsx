import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import type {
  CalculatorEngineStatus,
  CalculatorErrorCode,
  CalculatorResult,
  CalculatorSolution,
} from '../../lib/calculator';
import { StaticMath } from './StaticMath';
import { AlertIcon, CopyIcon, InfoIcon } from '../icons';

type Copy = readonly [english: string, chinese: string];

interface ResultPanelProps {
  result: CalculatorResult | null;
  isRunning: boolean;
  hasInput: boolean;
  engineStatus: CalculatorEngineStatus;
  className?: string;
  onCopy: (text: string, label: Copy) => void;
}

function errorCopy(
  code: CalculatorErrorCode,
  detail?: string,
): { title: string; description: string } {
  switch (code) {
    case 'empty':
      return {
        title: t('Nothing to evaluate', '没有可计算的内容'),
        description: t(
          'Type a formula in the editor first, then run it again.',
          '请先在编辑器中输入公式，然后再次计算。',
        ),
      };
    case 'too-long':
      return {
        title: t('Formula is too long', '公式过长'),
        description: t(
          'Keep the formula under 1,200 characters. Break large problems into smaller steps.',
          '请将公式控制在 1200 个字符以内，或将大问题拆成几步。',
        ),
      };
    case 'invalid':
      return {
        title: t('Invalid formula', '公式无效'),
        description: t(
          'Check the brackets, operators and function names. Empty slots left by the palette also count as invalid.',
          '请检查括号、运算符和函数名。符号面板留下的空位也会被视为无效。',
        ),
      };
    case 'unsupported-relation':
      return {
        title: t('Equation not supported', '不支持的方程'),
        description: t(
          'Only equations written with = are solved. Inequalities and other relations are not supported.',
          '目前只求解用 = 书写的方程，不支持不等式等其他关系。',
        ),
      };
    case 'no-unknown':
      return {
        title: t('No variable to solve for', '没有可求解的未知数'),
        description: t(
          'The equation has no unknown. Add a variable, for example x^2 - 5x + 6 = 0.',
          '方程中没有未知数。请加入变量，例如 x^2 - 5x + 6 = 0。',
        ),
      };
    case 'multiple-unknowns':
      return {
        title: t('Multiple variables found', '存在多个未知数'),
        description: detail
          ? t(
              `Found ${detail}. This tool solves one variable at a time.`,
              `发现 ${detail}。此工具一次只求解一个变量。`,
            )
          : t('This tool solves one variable at a time.', '此工具一次只求解一个变量。'),
      };
    case 'unsolvable':
      return {
        title: t('Cannot solve automatically', '无法自动求解'),
        description: t(
          'The solver could not find the solutions. Try isolating the variable or simplifying the equation.',
          '求解器未能找到解。请尝试先分离变量或化简方程。',
        ),
      };
    case 'unsupported':
      return {
        title: t('Cannot evaluate this expression', '无法计算此表达式'),
        description: t(
          'The expression uses an operation the engine cannot evaluate. Check the arguments and try simplifying it.',
          '该表达式包含计算引擎无法处理的操作。请检查参数或先化简。',
        ),
      };
    case 'undefined':
      return {
        title: t('Result is undefined', '结果未定义'),
        description: t(
          'The expression is undefined, for example 0 ÷ 0. Adjust the formula to get a defined value.',
          '该表达式无定义，例如 0 ÷ 0。请调整公式以获得有定义的结果。',
        ),
      };
    case 'infinite':
      return {
        title: t('Result is infinite', '结果为无穷大'),
        description: t(
          'Division by zero, a pole, or another unbounded operation has no finite value.',
          '除以零、极点或其他无界操作没有有限值。',
        ),
      };
    case 'too-large':
      return {
        title: t('Result is too large to display', '结果过大，无法显示'),
        description: t(
          'Both the exact and the numeric forms exceed the display limit. Try a smaller input.',
          '精确形式与数值形式都超出显示上限。请尝试更小的输入。',
        ),
      };
    default:
      return {
        title: t('Calculation failed', '计算失败'),
        description: t(
          'Something went wrong while computing. Try a simpler formula.',
          '计算过程中出现问题，请尝试更简单的公式。',
        ),
      };
  }
}

function displaySize(latex: string, large = false): string {
  if (latex.length > 150) return 'text-[13px]';
  if (latex.length > 80) return 'text-[15px]';
  if (latex.length > 46) return large ? 'text-[17px]' : 'text-[15.5px]';
  return large ? 'text-[24px] sm:text-[27px]' : 'text-[18px] sm:text-[19px]';
}

function SolutionRow({ variable, solution }: { variable: string; solution: CalculatorSolution }) {
  const latex = `${variable} = ${solution.exactLatex}`;
  return (
    <div className="rounded-xl border border-line bg-sunken/25 px-3.5 py-3">
      <div className="calc-hscroll max-w-full overflow-x-auto pb-0.5">
        <StaticMath latex={latex} display className={`${displaySize(latex)} text-ink`} />
      </div>
      {solution.approxLatex ? (
        <div className="mt-1.5 flex items-start gap-1.5 border-t border-line/70 pt-1.5">
          <span className="mt-1 shrink-0 font-mono text-[10.5px] text-faint">≈</span>
          <div className="calc-hscroll max-w-full overflow-x-auto">
            <StaticMath latex={solution.approxLatex} className="text-[13px] text-muted" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ResultPanel({
  result,
  isRunning,
  hasInput,
  engineStatus,
  className,
  onCopy,
}: ResultPanelProps) {
  const title = result?.kind === 'solutions' ? t('Solutions', '方程解') : t('Result', '结果');
  const errorInfo = result?.kind === 'error' ? errorCopy(result.code, result.detail) : null;
  const copyHelp =
    result?.kind === 'value' && !result.copyText
      ? t('Copy is unavailable because the result is too long.', '结果过长，无法复制。')
      : null;

  const status = (() => {
    if (isRunning) {
      if (engineStatus === 'loading') {
        return {
          label: t('Loading engine', '加载引擎'),
          tone: 'text-muted',
          dot: 'bg-accent pulse-dot',
        };
      }
      return {
        label: t('Computing', '计算中'),
        tone: 'text-muted',
        dot: 'bg-accent pulse-dot',
      };
    }
    if (!result) {
      if (engineStatus === 'failed') {
        return {
          label: t('Engine unavailable', '引擎未加载'),
          tone: 'text-danger',
          dot: 'bg-danger',
        };
      }
      return {
        label: hasInput ? t('Ready', '待计算') : t('Waiting', '等待输入'),
        tone: 'text-faint',
        dot: 'bg-line-strong',
      };
    }
    if (result.kind === 'error') {
      return { label: t('Needs attention', '需要修正'), tone: 'text-danger', dot: 'bg-danger' };
    }
    if (result.kind === 'value') {
      if (result.exactLatex && result.approxLatex) {
        return {
          label: t('Exact + decimal', '精确 + 数值'),
          tone: 'text-success',
          dot: 'bg-success',
        };
      }
      if (result.approxLatex) {
        return { label: t('Decimal', '数值'), tone: 'text-success', dot: 'bg-success' };
      }
      return { label: t('Exact', '精确'), tone: 'text-success', dot: 'bg-success' };
    }
    if (result.state === 'all') {
      return { label: t('Identity', '恒等式'), tone: 'text-muted', dot: 'bg-line-strong' };
    }
    if (result.state === 'none') {
      return { label: t('No solution', '无解'), tone: 'text-muted', dot: 'bg-line-strong' };
    }
    return {
      label:
        result.solutions.length === 1
          ? t('1 root', '1 个根')
          : t(`${result.solutions.length} roots`, `${result.solutions.length} 个根`),
      tone: 'text-success',
      dot: 'bg-success',
    };
  })();

  return (
    <section
      className={cn('flex min-w-0 flex-col', className)}
      aria-label={t('Calculator result', '计算结果')}
    >
      <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        <span
          className={cn('inline-flex items-center gap-1.5 font-mono text-[10.5px]', status.tone)}
          aria-live="polite"
        >
          <span className={cn('size-1.5 rounded-full', status.dot)} aria-hidden="true" />
          {status.label}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5" aria-live="polite">
        <div className="flex min-h-[320px] flex-1 flex-col">
          {isRunning ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
              <span className="pulse-dot size-2 rounded-full bg-accent" />
              <p className="text-[12px] text-muted">
                {engineStatus === 'loading'
                  ? t('Loading the math engine…', '正在加载数学引擎…')
                  : t('Computing…', '正在计算…')}
              </p>
              <p className="text-[10.5px] leading-relaxed text-faint">
                {engineStatus === 'loading'
                  ? t(
                      'The first run loads the engine once; later runs are instant.',
                      '首次计算会加载一次引擎，之后即可立即计算。',
                    )
                  : t(
                      'Exact and decimal forms are computed symbolically.',
                      '精确形式与小数形式均通过符号计算得出。',
                    )}
              </p>
            </div>
          ) : null}

          {!isRunning && !result ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
              <StaticMath latex="f(x)" display className="text-[30px] text-faint" />
              {engineStatus === 'failed' ? (
                <>
                  <p className="mt-1 text-[12px] text-muted">
                    {t('The math engine could not be loaded.', '数学引擎加载失败。')}
                  </p>
                  <p className="max-w-[260px] text-[10.5px] leading-relaxed text-faint">
                    {t(
                      'Check your connection, then press Evaluate to try again.',
                      '请检查网络连接，然后再次点击计算重试。',
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-[12px] text-muted">
                    {hasInput
                      ? t('Press Enter to evaluate', '按回车开始计算')
                      : t('Your answer appears here', '结果将显示在这里')}
                  </p>
                  <p className="max-w-[260px] text-[10.5px] leading-relaxed text-faint">
                    {t('Results are kept exact whenever possible.', '会尽可能保留精确形式。')}
                  </p>
                </>
              )}
            </div>
          ) : null}

          {!isRunning && result?.kind === 'value' ? (
            <div className="flex flex-1 flex-col">
              <span className="mono-label text-[10px] uppercase tracking-[0.12em]">
                {result.exactOmitted ? t('Approximate result', '近似结果') : t('Value', '结果')}
              </span>

              {result.exactLatex ? (
                <div className="calc-hscroll mt-2 max-w-full overflow-x-auto pb-1">
                  <StaticMath
                    latex={result.exactLatex}
                    display
                    className={`${displaySize(result.exactLatex, true)} text-ink`}
                  />
                </div>
              ) : null}

              {result.approxLatex ? (
                <div className="mt-3 flex items-start gap-2 border-t border-line pt-3">
                  <span className="mt-0.5 shrink-0 font-mono text-[12px] text-faint">≈</span>
                  <div className="calc-hscroll max-w-full overflow-x-auto">
                    <StaticMath
                      latex={result.approxLatex}
                      display
                      className="text-[15px] text-ink"
                    />
                  </div>
                </div>
              ) : null}

              {result.exactOmitted ? (
                <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
                  {t(
                    'The exact form is too long to display; the decimal approximation is shown instead.',
                    '精确形式过长无法显示，此处显示数值近似。',
                  )}
                </p>
              ) : null}

              {result.hasVariables ? (
                <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
                  {t(
                    'Symbolic result — substitute the variable with a value to get a number.',
                    '符号结果 — 代入变量的值即可得到数值。',
                  )}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                <button
                  type="button"
                  onClick={() =>
                    result.copyText && onCopy(result.copyText, ['Copy result', '复制结果'])
                  }
                  disabled={!result.copyText}
                  aria-describedby={copyHelp ? 'calc-copy-help' : undefined}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                >
                  <CopyIcon size={12} />
                  {t('Copy value', '复制结果')}
                </button>
                {result.exactLatex ? (
                  <button
                    type="button"
                    onClick={() => onCopy(result.exactLatex ?? '', ['Copy LaTeX', '复制 LaTeX'])}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
                  >
                    {t('Copy LaTeX', '复制 LaTeX')}
                  </button>
                ) : null}
              </div>
              {copyHelp ? (
                <p id="calc-copy-help" className="mt-2 text-[11px] leading-relaxed text-muted">
                  {copyHelp}
                </p>
              ) : null}
            </div>
          ) : null}

          {!isRunning && result?.kind === 'solutions' ? (
            <div className="flex flex-1 flex-col">
              {result.state === 'all' ? (
                <div className="rounded-xl border border-line bg-sunken/25 px-4 py-5 text-center">
                  <StaticMath
                    latex={`${result.variable} \\in \\mathbb{R}`}
                    display
                    className="text-[21px] text-ink"
                  />
                  <p className="mt-2 text-[11.5px] font-medium text-ink">
                    {t('Infinitely many solutions', '无穷多解')}
                  </p>
                  <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-muted">
                    {t(
                      'Both sides are equivalent, so every value of the variable is a solution.',
                      '等式两边等价，因此变量的任意取值都是解。',
                    )}
                  </p>
                </div>
              ) : null}

              {result.state === 'none' ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-line bg-sunken/20 px-4 py-10 text-center">
                  <span className="font-mono text-[24px] text-faint">∅</span>
                  <p className="mt-2 text-[12px] font-medium text-ink">
                    {t('No solutions', '无解')}
                  </p>
                  <p className="mx-auto mt-1 max-w-[260px] text-[11px] leading-relaxed text-muted">
                    {t(
                      `No value of ${result.variable} satisfies this equation.`,
                      `没有 ${result.variable} 的取值能满足该方程。`,
                    )}
                  </p>
                </div>
              ) : null}

              {result.state === 'solved' ? (
                <>
                  <span className="mono-label text-[10px] uppercase tracking-[0.12em]">
                    {t('Solved for', '求解变量')}{' '}
                    <span className="text-ink">{result.variable}</span>
                  </span>
                  <div className="mt-2.5 space-y-2">
                    {result.solutions.map((solution, index) => (
                      <SolutionRow
                        key={`${index}-${solution.exactLatex}`}
                        variable={result.variable}
                        solution={solution}
                      />
                    ))}
                  </div>

                  {result.complex || result.principal || result.truncated ? (
                    <div className="mt-3 space-y-1">
                      {result.complex ? (
                        <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
                          <InfoIcon size={11} className="mt-0.5 shrink-0" />
                          {t(
                            'Complex solutions are included; i is the imaginary unit.',
                            '包含复数解；i 为虚数单位。',
                          )}
                        </p>
                      ) : null}
                      {result.principal ? (
                        <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
                          <InfoIcon size={11} className="mt-0.5 shrink-0" />
                          {t(
                            'Principal roots within one period are shown; trigonometric solutions repeat periodically.',
                            '显示一个周期内的主值；三角方程的解会周期性重复。',
                          )}
                        </p>
                      ) : null}
                      {result.truncated ? (
                        <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
                          <InfoIcon size={11} className="mt-0.5 shrink-0" />
                          {t('Only the first solutions are displayed.', '仅显示前若干个解。')}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {result.copyText ? (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                      <button
                        type="button"
                        onClick={() =>
                          result.copyText && onCopy(result.copyText, ['Copy solutions', '复制解'])
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
                      >
                        <CopyIcon size={12} />
                        {t('Copy solutions', '复制解')}
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          {!isRunning && result?.kind === 'error' ? (
            <div role="alert" className="flex flex-1 flex-col">
              <div className="rounded-xl border border-danger/25 bg-danger/5 p-3.5">
                <div className="flex gap-2.5">
                  <AlertIcon size={15} className="mt-0.5 shrink-0 text-danger" />
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-danger">{errorInfo?.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-danger/80">
                      {errorInfo?.description}
                    </p>
                    {result.detail ? (
                      <p className="mt-2 break-all rounded-md bg-danger/10 px-2 py-1 font-mono text-[10.5px] text-danger/80">
                        {result.detail}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
                {t('Edit the formula, then run it again.', '修改公式后再次计算。')}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
