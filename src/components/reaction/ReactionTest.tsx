import { useEffect } from 'react';
import { Button } from '../ui/Button';
import { ReactionGuide } from './ReactionGuide';
import { reactionGrade } from '../../lib/reaction';
import { ROUND_OPTIONS, useReactionTest, type ReactionPhase } from '../../hooks/useReactionTest';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

const roundLabel = (round: number, total: number) =>
  t(`Round ${round} / ${total}`, `第 ${round} / ${total} 轮`);

const roundsLabel = (total: number) => t(`${total} rounds`, `${total} 轮`);

/** Phases where a click or key press is part of the test. */
const isResponding = (phase: ReactionPhase) => phase === 'waiting' || phase === 'signal';

/** Phases where the keyboard must not scroll the page or activate a button. */
const isRunning = (phase: ReactionPhase) =>
  phase === 'waiting' || phase === 'signal' || phase === 'early' || phase === 'result';

interface RoundPickerProps {
  total: number;
  onSelect: (value: number) => void;
}

function RoundPicker({ total, onSelect }: RoundPickerProps) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={t('Rounds', '测试轮数')}>
      <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
        {t('Rounds', '轮数')}
      </span>
      {ROUND_OPTIONS.map((option) => {
        const active = total === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option)}
            className={`h-9 min-w-9 rounded-full border px-3 font-mono text-[11px] transition-colors ${
              active
                ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function ReactionTest() {
  const test = useReactionTest();
  const { phase, round, totalRounds, times, lastTime, stats } = test;
  const isLastRound = times.length >= totalRounds;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && isRunning(phase) && !event.repeat) {
        event.preventDefault();
        test.reset();
        return;
      }
      const isActivationKey = event.code === 'Space' || event.key === ' ' || event.key === 'Enter';
      if (!isActivationKey) return;
      if (event.repeat) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!isRunning(phase)) return;

      // Keep the page still and stop a focused button from firing while the
      // key is the test input. Enter is included for keyboard and assistive
      // technology users.
      event.preventDefault();
      if (isResponding(phase)) test.respond(event.timeStamp);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, test]);

  const status = (() => {
    if (phase === 'idle') return roundsLabel(totalRounds);
    if (phase === 'summary') return roundsLabel(totalRounds);
    return roundLabel(round, totalRounds);
  })();

  const grade = stats ? reactionGrade(stats.average) : null;
  const gradeLabel =
    grade === 'excellent'
      ? t('Excellent', '优秀')
      : grade === 'pass'
        ? t('Pass', '及格')
        : grade === 'keep'
          ? t('Keep practicing', '继续练习')
          : '';

  const stageLabel = isResponding(phase)
    ? phase === 'signal'
      ? t('Reaction test area: click or press Enter now', '反应测试区域：立即点击或按回车')
      : t(
          'Reaction test area: wait for the signal, then click or press Enter',
          '反应测试区域：等待信号，变亮后点击或按回车',
        )
    : undefined;

  const announcement =
    phase === 'waiting'
      ? t('Waiting for the signal.', '等待信号。')
      : phase === 'signal'
        ? t('Click now!', '现在点击！')
        : phase === 'early'
          ? t('Too early. This round restarts.', '太早了，本轮重新开始。')
          : phase === 'result' && lastTime !== null
            ? t(`Round result: ${lastTime} milliseconds.`, `本轮成绩：${lastTime} 毫秒。`)
            : phase === 'summary' && stats
              ? t(
                  `Finished. Average ${stats.average} milliseconds.`,
                  `已完成，平均 ${stats.average} 毫秒。`,
                )
              : '';

  return (
    <>
      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-[13px] font-medium text-ink">{t('Reaction time', '反应时间')}</h2>
          <span className="mono-label" aria-live="polite">
            {status}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          <p
            className="sr-only"
            role="status"
            aria-live={phase === 'signal' ? 'assertive' : 'polite'}
          >
            {announcement}
          </p>
          <div
            data-phase={phase}
            className={cn(
              'reaction-stage relative flex min-h-[260px] w-full select-none touch-manipulation flex-col items-center justify-center rounded-2xl border border-line px-4 py-8 text-center sm:min-h-[340px]',
              !isRunning(phase) && phase !== 'summary' && 'bg-sunken/25',
              phase === 'summary' && 'bg-sunken/25',
              isResponding(phase) && 'cursor-pointer',
            )}
          >
            {phase === 'idle' ? (
              <div className="flex flex-col items-center gap-5">
                <p className="display max-w-[510px] text-balance text-[clamp(1.35rem,4vw,2rem)] leading-[1.3] text-ink">
                  {t(
                    'Press start, then click the moment the screen lights up.',
                    '点击开始，屏幕变亮后立刻点击。',
                  )}
                </p>
                <RoundPicker total={totalRounds} onSelect={test.setTotalRounds} />
                <Button size="lg" onClick={test.start} className="min-w-[160px]">
                  {t('Start', '开始')}
                </Button>
              </div>
            ) : null}

            {phase === 'waiting' ? (
              <div>
                <p className="display text-[clamp(1.9rem,5.4vw,2.7rem)]">
                  {t('Waiting for the signal…', '等待信号…')}
                </p>
                <p className="mt-3 text-[13px] opacity-80">
                  {t('Click or press Space once it lights up', '变亮后立刻点击或按空格键')}
                </p>
              </div>
            ) : null}

            {phase === 'signal' ? (
              <p className="display text-[clamp(2.6rem,7.5vw,3.8rem)]">{t('Click!', '点击！')}</p>
            ) : null}

            {phase === 'early' ? (
              <div>
                <p className="display text-[clamp(1.7rem,4.8vw,2.4rem)]">
                  {t('Too early! Wait for the signal.', '太早了！等信号出现再点')}
                </p>
                <p className="mt-3 text-[13px] opacity-80">
                  {t('This round restarts.', '本轮将重新开始。')}
                </p>
              </div>
            ) : null}

            {phase === 'result' ? (
              <div>
                <span className="mono-label">{roundLabel(round, totalRounds)}</span>
                <p className="mt-2 font-mono text-[clamp(2.6rem,8vw,4rem)] leading-none text-ink">
                  {lastTime}
                  <span className="ml-1.5 text-[14px] text-faint">ms</span>
                </p>
                <p className="mt-3 text-[10px] text-faint">
                  {isLastRound
                    ? t('Results coming up…', '即将显示成绩…')
                    : t('Next round starting…', '即将进入下一轮…')}
                </p>
              </div>
            ) : null}

            {phase === 'summary' && stats ? (
              <div className="w-full max-w-[540px]">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {(
                    [
                      { label: t('Fastest', '最快'), value: stats.fastest, emphasis: false },
                      { label: t('Average', '平均'), value: stats.average, emphasis: true },
                      { label: t('Slowest', '最慢'), value: stats.slowest, emphasis: false },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.label}
                      className={cn(
                        'rounded-2xl border px-2 py-3 sm:px-3 sm:py-4',
                        item.emphasis
                          ? 'border-accent/40 bg-accent-soft/40'
                          : 'border-line bg-surface',
                      )}
                    >
                      <span className="mono-label text-[10px] uppercase tracking-[0.12em]">
                        {item.label}
                      </span>
                      <p className="mt-1.5 font-mono text-[clamp(1.35rem,4.6vw,2rem)] leading-none text-ink">
                        {item.value}
                        <span className="ml-1 text-[10.5px] text-faint">ms</span>
                      </p>
                    </div>
                  ))}
                </div>

                {grade ? (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]',
                        grade === 'excellent'
                          ? 'border-accent/40 bg-accent-soft text-accent'
                          : 'border-line bg-surface text-muted',
                      )}
                    >
                      {gradeLabel}
                    </span>
                    <span className="text-[10.5px] text-faint">
                      {t('Based on the average', '按平均成绩评定')}
                    </span>
                  </div>
                ) : null}

                <div className="mt-4" aria-label={t('Round results', '各轮成绩')}>
                  <div className="grid grid-cols-5 gap-2" data-testid="round-slots">
                    {times.map((value, index) => (
                      <div
                        key={index}
                        className="flex flex-col gap-1 rounded-xl border border-line bg-surface px-2.5 py-2"
                      >
                        <span className="mono-label text-[10px]">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={cn(
                            'font-mono text-[11px]',
                            value === stats.fastest ? 'text-accent' : 'text-ink',
                          )}
                        >
                          {value} ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-col items-center gap-4">
                  <RoundPicker total={totalRounds} onSelect={test.setTotalRounds} />
                  <Button size="lg" onClick={test.start} className="min-w-[160px]">
                    {t('Try again', '再测一次')}
                  </Button>
                </div>
              </div>
            ) : null}

            {isResponding(phase) ? (
              <button
                type="button"
                aria-label={stageLabel}
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  test.respond(event.nativeEvent.timeStamp);
                }}
                onClick={(event) => {
                  // Keyboard and assistive-technology activation arrives as a
                  // click with detail 0; pointer clicks were handled on down.
                  if (event.detail === 0) test.respond(event.nativeEvent.timeStamp);
                }}
                className="absolute inset-0 z-10 cursor-pointer rounded-2xl bg-transparent p-0"
              />
            ) : null}
          </div>
        </div>
      </section>

      <ReactionGuide />
    </>
  );
}
