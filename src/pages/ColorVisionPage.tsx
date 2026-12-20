import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ToolPage, panel, CopyResult } from '../components/common/ToolPage';
import { ArrowRightIcon } from '../components/icons';
import { Guide } from '../components/common/Guide';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import { t } from '../lib/i18n';
import { digitStrokes, drawPlate, SIZE } from '../lib/colorPlate';
import {
  DIRECTIONS,
  AXES,
  DIGITS,
  REFERENCE,
  MIN_DISTANCE,
  MAX_DISTANCE,
  MAIN_COUNT,
  isDigit,
  planSession,
  swatch,
  correct,
  createSession,
  expected,
  scoreSession,
  selectPlate,
  type Axis,
  type Choice,
  type Plate,
  type Trial,
  type Digit,
} from '../lib/colorVision';

const example: Plate = {
  axis: 'protan',
  distance: 0.07,
  polarity: 1,
  target: 'right',
  seed: 378,
  kind: 'standard',
};

function direction(d: Choice) {
  if (isDigit(d)) return d;
  return {
    up: t('Up', '上'),
    down: t('Down', '下'),
    left: t('Left', '左'),
    right: t('Right', '右'),
    none: t('Cannot see', '看不出'),
  }[d];
}
function axisName(axis: Axis) {
  return {
    protan: t('Red · Protan', '红色方向 · Protan'),
    deutan: t('Green · Deutan', '绿色方向 · Deutan'),
    tritan: t('Blue · Tritan', '蓝色方向 · Tritan'),
  }[axis];
}
const fills = { protan: '#bb5344', deutan: '#358066', tritan: '#456eb8' };

function DotPlate({ plate, reveal = false }: { plate: Plate; reveal?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  useLayoutEffect(() => {
    try {
      drawPlate(ref.current!, plate, reveal);
    } catch {
      setError(true);
    }
  }, [plate, reveal]);
  return (
    <>
      {error && (
        <p role="alert">
          {t(
            'Unable to draw the plate. Try another browser.',
            '无法绘制色点图，请换用其他浏览器。',
          )}
        </p>
      )}
      <canvas
        ref={ref}
        width={SIZE}
        height={SIZE}
        className="block aspect-square w-full rounded-full"
        role="img"
        aria-label={t('Dot pattern', '色点图')}
        style={{ forcedColorAdjust: 'none' }}
      />
    </>
  );
}

function Before({ start }: { start: () => void }) {
  return (
    <div
      className={
        panel + ' mx-auto grid max-w-[820px] items-center gap-6 sm:grid-cols-[42%_1fr] sm:gap-8'
      }
    >
      <figure className="mx-auto w-full max-w-[min(270px,32vh)] sm:max-w-none">
        <DotPlate plate={example} />
        <figcaption className="mt-3 text-center text-sm text-muted">
          {t('Example · The ring opens to the right →', '示例 · 圆环缺口朝右 →')}
        </figcaption>
      </figure>
      <div className="grid gap-4">
        <h2 className="text-xl font-semibold">
          {t('What can you see in the dots?', '色点里藏着什么？')}
        </h2>
        <p className="text-sm leading-relaxed">
          {t(
            'Identify a digit or the gap in a ring. After two practice plates, complete 40 plates and up to 12 adaptive repeats. Some are blank. Choose “Cannot see” if unsure.',
            '辨认数字或圆环缺口方向。先练习 2 题，再完成 40 题，按需追加最多 12 题。有些图没有图案，看不清时请选「看不出」，不用猜。',
          )}
        </p>
        <ul className="grid list-disc gap-1.5 pl-4 text-sm leading-relaxed text-muted">
          <li>
            {t(
              'Turn off night mode, adaptive white balance and color filters.',
              '关闭夜览、护眼、原彩显示和色彩滤镜。',
            )}
          </li>
          <li>
            {t(
              'Use even room lighting. Face the screen at a comfortable distance and keep the viewing angle steady.',
              '在均匀的室内光线下正视屏幕，保持距离和角度不变。',
            )}
          </li>
          <li>
            {t(
              'Use a larger display if the dots are too small.',
              '若看不清单个色点，请换用更大的屏幕。',
            )}
          </li>
        </ul>
        <Button onClick={start} size="lg">
          {t('Start test', '开始测试')}
        </Button>
        <p className="text-xs leading-relaxed text-muted">
          {t(
            'For personal reference only. The test has not been clinically validated. Your answers stay in this tab.',
            '仅供自测，未经临床验证。答案仅保留在当前页面。',
          )}
        </p>
      </div>
    </div>
  );
}

function Review({ history }: { history: Trial[] }) {
  const misses = history.map((p, i) => ({ p, i })).filter(({ p }) => !correct(p));
  const [at, setAt] = useState(0);
  const [reveal, setReveal] = useState(false);
  if (!misses.length) return null;
  const { p, i } = misses[at];
  return (
    <Guide title={t('Review missed plates', '回看未答对的图') + ' · ' + misses.length}>
      <div className="grid justify-items-center gap-3 pb-2">
        <div className="w-full max-w-[340px]">
          <DotPlate plate={p} reveal={reveal} />
        </div>
        <p className="text-sm text-muted">
          {t('Plate ' + (i + 1), '第 ' + (i + 1) + ' 题')} ·{' '}
          {p.kind === 'contrast' || p.kind === 'blank'
            ? t('Control', '校验题')
            : p.kind === 'practice'
              ? t('Practice', '练习')
              : axisName(p.axis)}
        </p>
        <p className="text-sm">
          {t('Your answer · ', '你的选择 · ')}
          {direction(p.answer)}&emsp;{t('Target · ', '正确答案 · ')}
          {p.kind === 'blank' ? t('Blank', '无图案') : direction(expected(p))}
        </p>
        {p.distance > 0 && (
          <Button variant="secondary" size="sm" onClick={() => setReveal(!reveal)}>
            {reveal ? t('Original colors', '查看原图') : t('Show in high contrast', '高对比显示')}
          </Button>
        )}
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" disabled={!at} onClick={() => setAt(at - 1)}>
            {t('Previous', '上一张')}
          </Button>
          <span className="font-mono text-sm">
            {at + 1} / {misses.length}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={at === misses.length - 1}
            onClick={() => setAt(at + 1)}
          >
            {t('Next', '下一张')}
          </Button>
        </div>
      </div>
    </Guide>
  );
}

function formatRange(lo: string, hi: string) {
  return lo === hi ? lo : lo + ' – ' + hi;
}
function formatThreshold(d: number) {
  if (d < MIN_DISTANCE) return '<' + MIN_DISTANCE.toFixed(4);
  if (d > MAX_DISTANCE) return '>' + MAX_DISTANCE.toFixed(4);
  return d.toFixed(4);
}
function sensitivity(axis: Axis, d: number) {
  const value = (REFERENCE[axis] * 100) / d;
  if (value >= 180) return '≥180%';
  if (d > MAX_DISTANCE) return '<' + Math.ceil((REFERENCE[axis] * 100) / MAX_DISTANCE) + '%';
  return Math.round(value) + '%';
}

function ColorPairs() {
  const [reduction, setReduction] = useState(85);
  return (
    <Guide title={t('Compare confusion colors', '混淆色对比模拟')}>
      <p className="text-sm leading-relaxed text-muted">
        {t(
          'The left pair shows the original colors. The right pair shows the same colors moved closer along each axis. This illustrates a smaller color difference, not your personal vision.',
          '左侧为原始色对，右侧模拟沿对应混淆线缩小色差后的效果。示意图不代表你的实际视野。',
        )}
      </p>
      <label className="my-4 grid gap-2 text-sm">
        {t('Reduce color difference', '缩小色差')} · {reduction}%
        <input
          type="range"
          min="0"
          max="100"
          value={reduction}
          onChange={(e) => setReduction(Number(e.target.value))}
          className="w-full"
        />
      </label>
      {AXES.map((axis) => (
        <div key={axis} className="mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
          <span className="col-span-2">{axisName(axis)}</span>
          {[1, 1 - reduction / 100].map((scale, i) => (
            <div key={i} className="flex h-10 overflow-hidden rounded-lg">
              {[-1, 1].map((sign) => (
                <div
                  key={sign}
                  className="flex-1"
                  style={{
                    backgroundColor:
                      'rgb(' + swatch(axis, sign * scale * 0.035, 0.3).join(',') + ')',
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      ))}
    </Guide>
  );
}

function Results({ history, reset }: { history: Trial[]; reset: () => void }) {
  const { axes, overall, checks, practice, rushed, unreliable } = scoreSession(history);
  const heading = t('Three-axis accuracy', '三色视觉综合答对率');
  const integrity = t('Response checks', '作答校验') + ' · ' + checks.hits + ' / ' + checks.total;
  const quality =
    t('Practice', '练习') +
    ' · ' +
    practice.hits +
    ' / ' +
    practice.total +
    '　' +
    t('Under 0.35 s', '低于 0.35 秒') +
    ' · ' +
    rushed;
  const warning = t(
    'Practice or check errors, or many rapid responses, make this run unreliable. Check your settings and repeat at a comfortable pace.',
    '练习或校验有误，或快速作答较多，本次估计可靠性较低。请检查显示设置后按自己的节奏重测。',
  );
  const note = t(
    'This uncalibrated self-check has not been clinically validated. Ask an eye care professional if you have concerns.',
    '本次自测未经屏幕校准或临床验证，不能用于诊断。如有疑虑，请到眼科做标准色觉检查。',
  );
  const scale = t('Relative sensitivity', '相对辨色敏感度');
  const explanation = t(
    '100% marks the reference for this tool. Higher values mean smaller estimated color thresholds. The ranges are 80% model intervals, not population rankings or measures of cone function.',
    '100% 是本站参考线。数值越高，估计能分辨的色差越小。区间为模型估计的 80% 可信区间。百分比不代表人群排名或视锥细胞功能。',
  );
  const summary = [
    heading + ' · ' + overall.percent + '% (' + overall.hits + '/' + overall.total + ')',
    integrity,
    quality,
    unreliable ? warning : '',
    scale,
    ...axes.map(
      (a) =>
        axisName(a.axis) +
        ' · ' +
        sensitivity(a.axis, a.median) +
        ' (' +
        formatRange(sensitivity(a.axis, a.high), sensitivity(a.axis, a.low)) +
        ')',
    ),
    explanation,
    note,
  ]
    .filter(Boolean)
    .join('\n');
  return (
    <div className={panel + ' mx-auto max-w-[660px]'}>
      <div className="text-center" role="status">
        <h2 className="font-medium">{heading}</h2>
        <p className="my-3 font-mono text-5xl font-medium tracking-tight">{overall.percent}%</p>
        <p className="text-sm text-muted">
          {t('Scored plates', '计分题')} · {overall.hits} / {overall.total}&emsp;{integrity}
        </p>
        <p className="mt-1 text-xs text-muted">{quality}</p>
      </div>
      {unreliable && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm font-medium"
        >
          {warning}
        </p>
      )}
      <h2 className="mt-6 font-semibold">{scale}</h2>
      <div className="mt-3 grid gap-4">
        {axes.map((a) => (
          <div key={a.axis}>
            <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
              <h3 className="font-medium">{axisName(a.axis)}</h3>
              <strong className="font-mono text-lg">{sensitivity(a.axis, a.median)}</strong>
            </div>
            <div className="relative my-2 h-2 rounded-full bg-sunken">
              <div
                className="h-full rounded-full"
                style={{
                  width:
                    Math.min(
                      100,
                      ((REFERENCE[a.axis] / Math.min(MAX_DISTANCE, a.median)) * 100) / 1.8,
                    ) + '%',
                  background: fills[a.axis],
                }}
              />
              <div className="absolute -top-1 h-4 w-px bg-ink" style={{ left: 100 / 1.8 + '%' }} />
            </div>
            <p className="flex flex-wrap justify-between gap-1 text-xs tabular-nums text-muted">
              <span>
                {t('80% interval', '80% 可信区间')} ·{' '}
                {formatRange(sensitivity(a.axis, a.high), sensitivity(a.axis, a.low))}
              </span>
              <span>
                {t('Correct', '答对')} · {a.hits} / {a.total}
              </span>
            </p>
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted">{explanation}</p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{note}</p>
      <Guide title={t('Thresholds and adaptive repeats', '色差阈值与复测明细')}>
        <p className="mb-3 text-sm leading-relaxed text-muted">
          {t(
            'Estimated Δu′v′ and 80% interval. Values outside the tested range are shown as limits. Repeat plates count toward both estimates and accuracy.',
            '下表列出估计色差阈值 Δu′v′ 和 80% 可信区间。超出测试范围时只显示边界。复测计入阈值估计和答对率。',
          )}
        </p>
        <table className="w-full text-center text-xs tabular-nums sm:text-sm">
          <thead>
            <tr>
              <th className="text-left">{t('Axis', '方向')}</th>
              <th>{t('Threshold', '阈值')}</th>
              <th>{t('Interval', '区间')}</th>
              <th>{t('Repeats', '复测')}</th>
            </tr>
          </thead>
          <tbody>
            {axes.map((a) => (
              <tr key={a.axis} className="border-t border-line">
                <th className="py-3 text-left font-normal">{axisName(a.axis).split(' · ')[0]}</th>
                <td>{formatThreshold(a.median)}</td>
                <td>{formatRange(formatThreshold(a.low), formatThreshold(a.high))}</td>
                <td>{a.repeats}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Guide>
      <Review history={history} />
      <ColorPairs />
      <Guide title={t('Method and limitations', '测试依据与局限')}>
        <div className="grid gap-2 text-sm leading-relaxed text-muted">
          <p>
            {t(
              'This self-check uses three published confusion directions in CIE 1976 u′v′ space. Each dot uses an sRGB color calculated for the intended luminance. Actual colors depend on screen calibration.',
              '本工具在 CIE 1976 u′v′ 色度图上沿三条已发表的混淆线取色，按目标亮度计算各色点的 sRGB 值。屏幕校准情况会影响实际呈色。',
            )}
          </p>
          <p>
            {t(
              'The plates, difficulty levels and scoring are specific to this tool. A percentage is neither a population percentile nor the probability of a diagnosis.',
              '图案、难度和计分规则由本站设计。百分比不表示人群排名或患病概率。',
            )}
          </p>
          <p>
            {t(
              'A Bayesian model selects color distances by expected information gain. It assumes 10% random hits for digits, 25% for gaps and 6% lapses. “Cannot see” counts as a miss on scored plates. Practice and controls are excluded.',
              '贝叶斯模型根据预期信息增益选择色差。假设随机猜中数字和缺口的概率为 10% 和 25%，失误率为 6%。计分题选「看不出」计为未答对。练习和校验不计分。',
            )}
          </p>
          <p>
            {t(
              'Sensitivity = reference ÷ estimated threshold × 100%, displayed up to 180%. The provisional references (red and green 0.0062, blue 0.0105) are inspired by AREALME and use the same scale on all screens. They have not been validated for these plates.',
              '敏感度 = 参考阈值 ÷ 估计阈值 × 100%，显示上限为 180%。暂用参考值借鉴 AREALME，红、绿方向为 0.0062，蓝方向为 0.0105。所有屏幕使用同一标尺，这些参考值尚未针对本站图案验证。',
            )}
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-2 underline underline-offset-4">
            <a href="https://pubmed.ncbi.nlm.nih.gov/10492833/" target="_blank" rel="noreferrer">
              {t('Adaptive selection', '自适应选题研究')}
            </a>
            <a
              href="https://www.arealme.com/color-blindness-test/zh/"
              target="_blank"
              rel="noreferrer"
            >
              AREALME
            </a>
            <a
              href="https://pmc.ncbi.nlm.nih.gov/articles/PMC5316232/"
              target="_blank"
              rel="noreferrer"
            >
              {t('Color confusion axes', '混淆线研究')}
            </a>
            <a href="https://pubmed.ncbi.nlm.nih.gov/40793535/" target="_blank" rel="noreferrer">
              {t('Display calibration', '屏幕校准研究')}
            </a>
            <a
              href="https://www.nei.nih.gov/eye-health-information/eye-conditions-and-diseases/color-blindness/testing-color-vision-deficiency"
              target="_blank"
              rel="noreferrer"
            >
              {t('Clinical testing · NEI', '专业色觉检查 · NEI')}
            </a>
          </div>
        </div>
      </Guide>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <CopyResult text={summary} caption={t('Copy results', '复制结果')} />
        <Button onClick={reset}>{t('Test again', '重新测试')}</Button>
      </div>
    </div>
  );
}

function DigitGlyph({ digit }: { digit: Digit }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-186 -270 372 540"
      width="18"
      height="26"
      stroke="currentColor"
      strokeLinecap="round"
    >
      {digitStrokes[Number(digit)].map(({ r, ...line }, i) => (
        <line key={i} {...line} strokeWidth={2 * r} />
      ))}
    </svg>
  );
}

const pad = {
  up: ['col-start-2 row-start-1', '-rotate-90'],
  left: ['col-start-1 row-start-2', 'rotate-180'],
  none: ['col-start-2 row-start-2 bg-sunken text-sm', ''],
  right: ['col-start-3 row-start-2', ''],
  down: ['col-start-2 row-start-3', 'rotate-90'],
} as const;

function Assessment({ reset }: { reset: () => void }) {
  const [session] = useState(createSession);
  const [history, setHistory] = useState<Trial[]>([]);
  const [paused, setPaused] = useState(false);
  const plan = planSession(session, history);
  const plate = selectPlate(plan, history);
  const started = useRef(0);
  const last = useRef(-Infinity);
  useLayoutEffect(() => {
    started.current = performance.now();
  }, [history, paused]);
  const digit = plate && isDigit(plate.target);
  function answer(choice: Choice) {
    const now = performance.now();
    if (paused || !plate || now - last.current < 280) return;
    last.current = now;
    setHistory([...history, { ...plate, answer: choice, elapsed: now - started.current }]);
  }
  function undo() {
    if (!paused && history.length) setHistory(history.slice(0, -1));
  }
  useEffect(() => {
    if (paused || !plate) return;
    function handle(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable], [role="dialog"]')
      )
        return;
      const index = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key);
      if (e.key === 'Backspace') undo();
      else if (digit && isDigit(e.key)) answer(e.key);
      else if (!digit && index >= 0) answer(DIRECTIONS[index]);
      else if (e.key === ' ' && !(e.target instanceof HTMLElement && e.target.closest('button,a')))
        answer('none');
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
  if (!plate) return <Results history={history} reset={reset} />;
  const practice = plate.kind === 'practice';
  const repeat = plate.kind === 'repeat';
  const index = history.length - (practice ? 0 : repeat ? 2 + MAIN_COUNT : 2);
  const count = practice ? 2 : repeat ? plan.length - 2 - MAIN_COUNT : MAIN_COUNT;
  const prompt = digit ? t('Digit', '辨认数字') : t('Gap', '缺口方向');
  const keys =
    'flex h-12 touch-manipulation items-center justify-center rounded-xl border border-line-strong font-medium transition-colors hover:border-ink hover:bg-sunken active:bg-accent-soft disabled:opacity-40 sm:h-[52px] ';
  return (
    <div
      className={
        panel +
        ' mx-auto grid max-w-[540px] gap-3 [@media(min-width:640px)_and_(max-height:650px)]:max-w-[820px]'
      }
    >
      <div className="flex items-center justify-between gap-1">
        <div aria-live="polite" className="text-xs tabular-nums sm:text-sm">
          <span>
            {practice ? t('Practice', '练习') : repeat ? t('Repeat', '复测') : t('Test', '测试')}{' '}
            {index + 1}/{count}
          </span>
          <h2 className="font-medium">
            {prompt}
            {practice ? ' · ' + direction(plate.target) : ''}
          </h2>
        </div>
        <div className="flex">
          <Button variant="ghost" size="sm" disabled={paused || !history.length} onClick={undo}>
            {t('Undo', '撤回')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPaused(!paused)}>
            {paused ? t('Resume', '继续') : t('Pause', '暂停')}
          </Button>
        </div>
      </div>
      <ProgressBar label={t('Completed plates', '答题进度')} value={(100 * index) / count} />
      <div className="grid items-center gap-4 [@media(min-width:640px)_and_(max-height:650px)]:grid-cols-2">
        <div className="mx-auto grid aspect-square w-full max-w-[clamp(220px,100svh-310px,440px)] place-items-center sm:max-w-[clamp(230px,100svh-400px,440px)] [@media(min-width:640px)_and_(max-height:650px)]:max-w-[clamp(180px,100svh-210px,400px)]">
          {paused ? (
            <p className="text-muted">{t('Paused', '已暂停')}</p>
          ) : (
            <DotPlate plate={plate} />
          )}
        </div>
        {digit ? (
          <div
            role="group"
            aria-label={t('Choose the digit', '选择数字')}
            className="mx-auto grid w-full max-w-[312px] grid-cols-4 gap-2"
          >
            {[...DIGITS.slice(1), '0' as const, 'none' as const].map((d) => (
              <button
                key={d}
                type="button"
                disabled={paused}
                onClick={() => answer(d)}
                aria-label={direction(d)}
                className={keys + (d === 'none' ? 'col-span-2 bg-sunken text-sm' : 'text-lg')}
              >
                {d === 'none' ? direction(d) : <DigitGlyph digit={d} />}
              </button>
            ))}
          </div>
        ) : (
          <div
            role="group"
            aria-label={t('Choose the gap direction', '选择缺口方向')}
            className="mx-auto grid w-full max-w-[312px] grid-cols-3 gap-2"
          >
            {(['up', 'left', 'none', 'right', 'down'] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-label={direction(d)}
                disabled={paused}
                onClick={() => answer(d)}
                className={keys + pad[d][0]}
              >
                {d === 'none' ? (
                  direction(d)
                ) : (
                  <ArrowRightIcon className={pad[d][1]} size={26} strokeWidth={1.8} />
                )}
              </button>
            ))}
          </div>
        )}
      </div>
      {paused && (
        <Button variant="ghost" onClick={reset}>
          {t('Discard and restart', '放弃本轮并重新开始')}
        </Button>
      )}
    </div>
  );
}
export default function ColorVisionPage() {
  const [active, setActive] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  function change(next: boolean) {
    setActive(next);
    requestAnimationFrame(() => {
      const node = top.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      // The site's 96px scroll padding would push the lower arrow off a
      // short phone screen. Only reserve space for an actual sticky header.
      const margin = window.matchMedia('(min-width: 640px)').matches ? 80 : 8;
      if (rect.top < margin || rect.bottom > window.innerHeight) {
        window.scrollTo({ top: window.scrollY + rect.top - margin, behavior: 'instant' });
      }
    });
  }
  return (
    <ToolPage
      guide={t(
        'Use the arrow or number keys to identify a gap or digit. Backspace undoes an answer. The test adjusts color differences separately on three axes and adds repeats when estimates are broad or near the reference. Accuracy includes all scored plates. Sensitivity is relative to this tool’s provisional references.',
        '按方向键或数字键选择缺口方向或数字，退格键可撤回答案。测试会分三个方向调整色差，在估计范围较宽或接近参考值时追加复测。综合答对率统计所有计分题，敏感度按本站暂定参考值换算。',
      )}
    >
      <div ref={top}>
        {active ? (
          <Assessment reset={() => change(false)} />
        ) : (
          <Before start={() => change(true)} />
        )}
      </div>
    </ToolPage>
  );
}
