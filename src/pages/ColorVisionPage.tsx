import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ToolPage, panel, CopyResult } from '../components/common/ToolPage';
import { ArrowRightIcon } from '../components/icons';
import { Guide } from '../components/common/Guide';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import { t } from '../lib/i18n';
import { drawPlate, SIZE } from '../lib/colorPlate';
import {
  DIRECTIONS,
  DISTANCES,
  correct,
  createSession,
  expected,
  scoreSession,
  selectPlate,
  type Axis,
  type Choice,
  type Plate,
  type Trial,
} from '../lib/colorVision';

const example: Plate = { axis: 'protan', level: 0, gap: 'right', seed: 378, kind: 'standard' };
const arrows = { up: '↑', right: '→', down: '↓', left: '←', none: '—' };
function direction(d: Choice) {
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

function DotPlate({ plate }: { plate: Plate }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  useLayoutEffect(() => {
    try {
      drawPlate(ref.current!, plate);
    } catch {
      setError(true);
    }
  }, [plate]);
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
          {t('Which way does the ring open?', '圆环的缺口朝哪边？')}
        </h2>
        <p className="text-sm leading-relaxed">
          {t(
            'Choose one of four directions on each of 49 plates. Some have no ring. If unsure, choose “Cannot see” instead of guessing.',
            '共 49 张色点图，选择圆环缺口的方向。有些图没有圆环。看不清时请选「看不出」，不用猜。',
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
  if (!misses.length) return null;
  const { p, i } = misses[at];
  return (
    <Guide title={t('Review missed plates', '回看未答对的图') + ' · ' + misses.length}>
      <div className="grid justify-items-center gap-3 pb-2">
        <div className="w-full max-w-[340px]">
          <DotPlate plate={p} />
        </div>
        <p className="text-sm text-muted">
          {t('Plate ' + (i + 1), '第 ' + (i + 1) + ' 题')} ·{' '}
          {p.kind === 'contrast' || p.kind === 'blank' ? t('Control', '校验题') : axisName(p.axis)}
        </p>
        <p className="text-sm">
          {t('Your answer · ', '你的选择 · ')}
          {direction(p.answer)}&emsp;{t('Target · ', '图中缺口 · ')}
          {p.kind === 'blank'
            ? t('No ring', '无圆环')
            : arrows[expected(p)] + ' ' + direction(expected(p))}
        </p>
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

function Results({ history, reset }: { history: Trial[]; reset: () => void }) {
  const { axes, overall, checks } = scoreSession(history);
  const consistent = axes.reduce((sum, a) => sum + a.consistent, 0);
  const checked = checks.hits === checks.total;
  const heading = t('Three-axis accuracy', '三色视觉综合答对率');
  const integrity = t('Response checks', '作答校验') + ' · ' + checks.hits + ' / ' + checks.total;
  const warning = t(
    'A control was missed. Results may be unreliable. Check your display and repeat without guessing.',
    '有校验题未答对，本次结果可能不可靠。请检查显示设置，避免猜测后重新测试。',
  );
  const note = t(
    'Scores describe this run on this display. They do not measure cone function or rule out color vision deficiency. Ask an eye care professional if you have concerns.',
    '得分只反映本次在这块屏幕上的表现，不能衡量视锥细胞功能或排除色觉异常。如有疑虑，请到眼科做标准色觉检查。',
  );
  const summary = [
    heading + ' · ' + overall.percent + '% (' + overall.hits + '/' + overall.total + ')',
    ...axes.map((a) => axisName(a.axis) + ' · ' + a.percent + '% (' + a.hits + '/' + a.total + ')'),
    integrity,
    t('Matching outcomes · ', '同档两测结果一致 · ') + consistent + ' / 18',
    checked ? '' : warning,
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
          {t('Standard plates', '标准题')} · {overall.hits} / {overall.total}&emsp;{integrity}
        </p>
      </div>
      {!checked && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-line bg-sunken p-3 text-sm font-medium"
        >
          {warning}
        </p>
      )}
      <div className="mt-6 grid gap-5">
        {axes.map((a) => (
          <div key={a.axis}>
            <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
              <h3 className="font-medium">{axisName(a.axis)}</h3>
              <span className="font-mono">
                <span className="text-xs text-muted">
                  {a.hits} / {a.total}
                </span>
                &emsp;<strong className="text-lg">{a.percent}%</strong>
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunken">
              <div
                className="h-full rounded-full"
                style={{ width: a.percent + '%', background: fills[a.axis] }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm leading-relaxed text-muted">
        {t(
          'Each percentage uses 12 standard plates per direction. The total uses all 36. Repeats and checks are separate.',
          '各项按每个方向 12 道标准题计算，综合分按全部 36 题计算。复测与校验题单列。',
        )}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-muted">{note}</p>
      <Guide title={t('Color distance and adaptive repeats', '色差与自适应复测明细')}>
        <p className="mb-3 text-sm leading-relaxed text-muted">
          {t(
            'Correct / shown, including repeats. Smaller distances mean less color contrast. The last row shows repeats alone.',
            '表内为答对数 / 出题数，含复测。色差数值越小，越难分辨。末行单列复测成绩。',
          )}
        </p>
        <p className="mb-3 text-sm text-muted">
          {t(
            'Of 18 matched pairs, ' +
              consistent +
              ' had the same outcome both times (two hits or two misses).',
            '18 组同档标准题中，' + consistent + ' 组两次都答对或都未答对。',
          )}
        </p>
        <table className="w-full text-center text-sm tabular-nums">
          <thead>
            <tr>
              <th className="py-2 text-left">Δu′v′</th>
              <th>{t('Red', '红')}</th>
              <th>{t('Green', '绿')}</th>
              <th>{t('Blue', '蓝')}</th>
            </tr>
          </thead>
          <tbody>
            {[...DISTANCES, null].map((d, i) => (
              <tr key={i} className="border-t border-line">
                <th className="py-2 text-left font-normal">
                  {d === null ? t('Repeats', '复测') : d.toFixed(3)}
                </th>
                {axes.map((a) => {
                  const result = d === null ? a.repeat : a.levels[i];
                  return (
                    <td key={a.axis}>
                      {result.hits} / {result.total}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Guide>
      <Review history={history} />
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
          <div className="flex flex-wrap gap-x-4 gap-y-2 underline underline-offset-4">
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
  const [plate, setPlate] = useState(() => selectPlate(session[0], []));
  const last = useRef(-Infinity);
  const finished = history.length === session.length;
  function answer(choice: Choice) {
    if (paused || finished || performance.now() - last.current < 280) return;
    last.current = performance.now();
    const next = [...history, { ...plate, answer: choice }];
    setHistory(next);
    if (next.length < session.length) setPlate(selectPlate(session[next.length], next));
  }
  useEffect(() => {
    if (paused || finished) return;
    function handle(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('input,textarea,select,[contenteditable], [role="dialog"]')
      )
        return;
      const index = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key);
      if (index < 0) return;
      e.preventDefault();
      answer(DIRECTIONS[index]);
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });
  if (finished) return <Results history={history} reset={reset} />;
  return (
    <div
      className={
        panel +
        ' mx-auto grid max-w-[540px] gap-3 [@media(min-width:640px)_and_(max-height:650px)]:max-w-[820px]'
      }
    >
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite" className="font-mono text-sm">
          {history.length + 1} / {session.length}
        </p>
        <h2 className="text-sm font-medium">{t('Gap direction', '缺口方向')}</h2>
        <Button variant="ghost" size="sm" onClick={() => setPaused(!paused)}>
          {paused ? t('Resume', '继续') : t('Pause', '暂停')}
        </Button>
      </div>
      <ProgressBar
        label={t('Completed plates', '答题进度')}
        value={(100 * history.length) / session.length}
      />
      <div className="grid items-center gap-4 [@media(min-width:640px)_and_(max-height:650px)]:grid-cols-2">
        <div className="mx-auto grid aspect-square w-full max-w-[clamp(230px,100svh-310px,440px)] place-items-center sm:max-w-[clamp(230px,100svh-400px,440px)] [@media(min-width:640px)_and_(max-height:650px)]:max-w-[clamp(180px,100svh-210px,400px)]">
          {paused ? (
            <p className="text-muted">{t('Paused', '已暂停')}</p>
          ) : (
            <DotPlate plate={plate} />
          )}
        </div>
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
              className={
                'flex h-12 touch-manipulation items-center justify-center rounded-xl border border-line-strong font-medium transition-colors hover:border-ink hover:bg-sunken active:bg-accent-soft disabled:opacity-40 sm:h-[52px] ' +
                pad[d][0]
              }
            >
              {d === 'none' ? (
                direction(d)
              ) : (
                <ArrowRightIcon className={pad[d][1]} size={26} strokeWidth={1.8} />
              )}
            </button>
          ))}
        </div>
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
        'Choose the direction of the gap with the buttons or arrow keys. The ring and background share six randomized luminance levels. For each color axis you see six color distances twice, plus three adaptive repeats. Two high-contrast rings and two empty patterns check responses. The percentages count correct answers, including misses in the denominator. No population norms are used.',
        '点击按钮或用方向键选择缺口方向。圆环和背景使用相同的六档随机亮度。每个色觉方向有六档色差，每档测两次，另有三次自适应复测。两张高亮度对比图和两张空白色点图用于校验。百分比按标准题答对数除以题数计算，选择「看不出」也计入分母，不使用人群常模。',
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
