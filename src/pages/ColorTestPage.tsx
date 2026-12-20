import { useEffect, useRef, useState } from 'react';
import { Choices, panel, ToolPage } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import { DURATION, LEVELS, makeRound } from '../lib/colorTest';
import { t } from '../lib/i18n';

type Phase = 'ready' | 'playing' | 'done';
export default function ColorTestPage() {
  const [mode, setMode] = useState<'timed' | 'practice'>('timed');
  const [phase, setPhase] = useState<Phase>('ready');
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number[]>([]);
  const [round, setRound] = useState(() => makeRound(0, () => 0.4));
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(0);
  const timed = mode === 'timed',
    playing = phase === 'playing',
    done = phase === 'done';
  const errors = mistakes.reduce((a, b) => a + b, 0) + wrong.length;
  const complete = score === LEVELS;
  const remaining = DURATION - elapsed;
  function start() {
    started.current = performance.now();
    setElapsed(0);
    setScore(0);
    setMistakes([]);
    setWrong([]);
    setRound(makeRound(0));
    setPhase('playing');
  }
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const seconds = (performance.now() - started.current) / 1000;
      if (timed && seconds >= DURATION) {
        setElapsed(DURATION);
        setPhase('done');
      } else setElapsed(seconds);
    }, 100);
    return () => clearInterval(timer);
  }, [playing, timed]);
  function pick(index: number) {
    if (!playing || wrong.includes(index)) return;
    const seconds = (performance.now() - started.current) / 1000;
    if (timed && seconds >= DURATION) {
      setElapsed(DURATION);
      setPhase('done');
      return;
    }
    if (round.target !== index) {
      setWrong([...wrong, index]);
      return;
    }
    setMistakes([...mistakes, wrong.length]);
    setWrong([]);
    setScore(score + 1);
    if (score + 1 === LEVELS) {
      setElapsed(seconds);
      setPhase('done');
    } else setRound(makeRound(score + 1));
  }
  return (
    <ToolPage
      guide={t(
        'Each grid contains one lighter or darker tile. A wrong tile counts once and is marked with a cross. The grid grows and the contrast decreases over 20 rounds. Display settings and ambient light affect your score. This is a game, not a diagnostic test.',
        '每关有一个色块稍亮或稍暗，点错会标记叉号，同一块只记一次。共 20 关，方格逐渐增多，色差逐渐缩小。屏幕设置和环境光会影响结果，游戏仅供娱乐。',
      )}
    >
      <div className={panel + ' mx-auto grid max-w-[540px] justify-items-center gap-4'}>
        {!playing && (
          <Choices
            name={t('Mode', '模式')}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setPhase('ready');
              setScore(0);
              setWrong([]);
              setRound(makeRound(0, () => 0.4));
            }}
            items={[
              ['timed', t('60 seconds', '限时 60 秒')],
              ['practice', t('Practice', '自由练习')],
            ]}
          />
        )}
        {phase === 'ready' ? (
          <p className="text-center text-sm text-muted">
            {t(
              'Find the one tile with a different shade. 20 rounds.',
              '找出颜色不同的那一块，共 20 关。',
            )}
          </p>
        ) : (
          <div className="grid w-full gap-3">
            {done && (
              <h2 role="status" className="text-center text-xl font-medium">
                {complete
                  ? t('All rounds cleared', '全部通关')
                  : timed && remaining <= 0
                    ? t('Time’s up', '时间到')
                    : t('Round summary', '本次成绩')}
              </h2>
            )}
            <div className="grid grid-cols-3 text-center">
              {[
                [t('Solved', '已通过'), score + ' / ' + LEVELS],
                [t('Mistakes', '失误'), errors],
                [
                  playing && timed ? t('Time left', '剩余时间') : t('Time', '用时'),
                  (playing && timed ? remaining : elapsed).toFixed(1) + ' s',
                ],
              ].map(([name, value]) => (
                <div key={name}>
                  <p className="text-xs text-muted">{name}</p>
                  <p className="mt-1 font-mono text-xl tabular-nums">{value}</p>
                </div>
              ))}
            </div>
            <ProgressBar value={(100 * score) / LEVELS} label={t('Rounds solved', '通关进度')} />
            <p aria-live="polite" className="text-center text-sm text-muted">
              {playing
                ? wrong.length
                  ? t('Try another tile', '再试一个色块')
                  : t(
                      'Round ' + (score + 1) + ' · Find the odd shade',
                      '第 ' + (score + 1) + ' 关 · 找出不同的色块',
                    )
                : complete
                  ? t('First try · ', '一次答对 · ') +
                    mistakes.filter((n) => !n).length +
                    ' / ' +
                    LEVELS
                  : t('The ring marks the answer.', '圆圈标出了本关答案。')}
            </p>
          </div>
        )}
        {(!complete || !done) && (
          <div
            className="grid aspect-square w-full max-w-[clamp(244px,54vh,440px)] auto-rows-fr gap-1 min-[370px]:gap-1.5 sm:gap-2"
            style={{ gridTemplateColumns: 'repeat(' + round.size + ',minmax(0,1fr))' }}
          >
            {Array.from({ length: round.size ** 2 }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-label={t('Tile ' + (i + 1), '色块 ' + (i + 1))}
                disabled={!playing}
                className="grid touch-manipulation place-items-center rounded-lg text-white disabled:opacity-100 sm:rounded-xl"
                style={{ backgroundColor: i === round.target ? round.odd : round.base }}
                onClick={() => pick(i)}
              >
                {wrong.includes(i) ? (
                  '×'
                ) : done && i === round.target ? (
                  <span className="size-1/2 rounded-full border-[3px] border-white shadow-sm" />
                ) : null}
              </button>
            ))}
          </div>
        )}
        {playing ? (
          <Button variant="secondary" size="sm" onClick={() => setPhase('done')}>
            {t('Finish', '结束本轮')}
          </Button>
        ) : (
          <Button className="min-w-40" onClick={start}>
            {done ? t('Play again', '再来一次') : t('Start', '开始测试')}
          </Button>
        )}
      </div>
    </ToolPage>
  );
}
