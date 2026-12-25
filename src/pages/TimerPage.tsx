import { useState, useRef, useEffect } from 'react';
import { ToolPage, field, panel } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { IconButton } from '../components/ui/IconButton';
import { PlusIcon, TrashIcon, PlayIcon, PauseIcon } from '../components/icons';
import { Dialog } from '../components/ui/Dialog';
import { t } from '../lib/i18n';

type Kind = 'timer' | 'watch';
function format(ms: number, precise: boolean) {
  const seconds = precise ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
  const hhmmss = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
  return precise ? hhmmss + '.' + String(Math.floor(ms / 10) % 100).padStart(2, '0') : hhmmss;
}
function chime(audio: AudioContext) {
  for (const delay of [0, 0.28, 0.56]) {
    const osc = audio.createOscillator(),
      volume = audio.createGain();
    const start = audio.currentTime + delay;
    osc.frequency.value = 880;
    volume.gain.setValueAtTime(0.12, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
    osc.connect(volume).connect(audio.destination);
    osc.start(start);
    osc.stop(start + 0.25);
  }
}

function Clock({ id, kind, remove }: { id: number; kind: Kind; remove?: () => void }) {
  const watch = kind === 'watch';
  const title = (watch ? t('Stopwatch', '秒表') : t('Countdown', '倒计时')) + ' ' + id;
  const [name, setName] = useState(title);
  const [duration, setDuration] = useState(['0', '5', '0']);
  const [laps, setLaps] = useState<number[]>([]);
  const [full, setFull] = useState(false);
  const [fallback, setFallback] = useState(false);
  const root = useRef<HTMLElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const [started, setStarted] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const running = started !== null;
  const total = (+duration[0] * 3600 + +duration[1] * 60 + +duration[2]) * 1000;
  const valid =
    watch ||
    (total > 0 && duration.every((v, i) => /^\d{1,2}$/.test(v) && +v <= (i === 0 ? 99 : 59)));
  const finished = !watch && valid && elapsed >= total;
  const editable = !watch && !running && !elapsed;
  useEffect(() => {
    if (started === null) return;
    const tick = () => {
      const next = Math.max(0, Date.now() - started);
      if (!watch && next >= total) {
        setElapsed(total);
        setStarted(null);
        if (audio.current?.state === 'running') chime(audio.current);
      } else setElapsed(next);
    };
    const handle = window.setInterval(tick, watch ? 32 : 100);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(handle);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [started, total, watch]);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      void audio.current?.close();
    };
  }, []);
  function reset() {
    setStarted(null);
    setElapsed(0);
    setLaps([]);
  }
  function toggle() {
    if (started !== null) {
      setElapsed(Math.max(0, Date.now() - started));
      setStarted(null);
      return;
    }
    if (!watch) {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().catch(() => {});
      } catch {
        /* The visual completion state remains available. */
      }
    }
    if (finished) setElapsed(0);
    setStarted(Date.now() - (finished ? 0 : elapsed));
  }
  async function expand() {
    if (full) {
      await document.exitFullscreen();
      return;
    }
    if (fallback) {
      setFallback(false);
      return;
    }
    try {
      if (!root.current?.requestFullscreen) throw new Error();
      await root.current.requestFullscreen();
    } catch {
      setFallback(true);
    }
  }
  const expanded = full || fallback;
  const display = watch ? elapsed : Math.max(0, total - elapsed);
  const content = (
    <>
      <div className="flex items-center justify-between gap-1">
        <input
          aria-label={t('Label for ', '名称 ') + title}
          className="h-10 w-0 flex-1 rounded-lg px-1 font-medium hover:bg-sunken"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={title}
          maxLength={64}
        />
        <Button variant="ghost" size="sm" onClick={() => void expand()}>
          {expanded ? t('Exit full screen', '退出全屏') : t('Full screen', '全屏')}
        </Button>
        {!expanded && remove && (
          <IconButton label={t('Remove ', '移除') + (name || title)} onClick={remove}>
            <TrashIcon size={16} />
          </IconButton>
        )}
      </div>
      <div
        className={
          '@container flex flex-col justify-center gap-5 py-[clamp(1.5rem,4svh,3rem)] text-center ' +
          (expanded ? 'flex-1' : '')
        }
      >
        <div
          role="timer"
          className={
            'font-medium leading-tight tracking-tight tabular-nums ' +
            (expanded ? 'text-[min(15cqw,30vh)]' : 'text-[min(14cqw,5rem)]')
          }
        >
          {valid ? format(display, watch) : '--:--:--'}
        </div>
        {!watch && (
          <div className="h-1 overflow-hidden rounded-full bg-sunken">
            <div
              className="h-full bg-accent"
              style={{ width: (valid ? Math.max(0, 1 - elapsed / total) * 100 : 0) + '%' }}
            />
          </div>
        )}
        {editable && (
          <div className="mx-auto grid w-full max-w-xs grid-cols-3 gap-2">
            {[t('Hours', '时'), t('Minutes', '分'), t('Seconds', '秒')].map((unit, i) => (
              <label key={unit} className="grid min-w-0 gap-1 text-xs text-muted">
                {unit}
                <input
                  type="number"
                  min={0}
                  max={i === 0 ? 99 : 59}
                  className={field + ' text-center'}
                  value={duration[i]}
                  onChange={(e) =>
                    setDuration(duration.map((v, j) => (j === i ? e.target.value : v)))
                  }
                />
              </label>
            ))}
          </div>
        )}
        {!valid && (
          <p className="text-sm text-danger">
            {t(
              'Set a duration between 00:00:01 and 99:59:59.',
              '请设置 00:00:01 至 99:59:59 之间的时长。',
            )}
          </p>
        )}
        <div aria-live="polite" className="empty:hidden">
          {finished ? <strong className="text-accent">{t('Time’s up!', '时间到！')}</strong> : null}
        </div>
        <div className="flex flex-wrap justify-center gap-2 max-sm:[&>button]:px-3">
          <Button
            disabled={!valid}
            onClick={toggle}
            icon={running ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          >
            {running
              ? t('Pause', '暂停')
              : finished
                ? t('Restart', '重新开始')
                : elapsed
                  ? t('Resume', '继续')
                  : t('Start', '开始')}
          </Button>
          {watch && (
            <Button
              variant="secondary"
              disabled={!running}
              onClick={() => setLaps([...laps, Date.now() - started!])}
            >
              {t('Lap', '分段')}
            </Button>
          )}
          <Button variant="ghost" onClick={reset} disabled={!elapsed && !running}>
            {t('Reset', '重置')}
          </Button>
        </div>
      </div>
      {watch && laps.length > 0 && (
        <div className="max-h-52 overflow-y-auto border-t border-line text-xs tabular-nums sm:text-sm">
          <div className="sticky top-0 flex justify-between bg-surface py-2 text-muted">
            <span>{t('Lap', '段次')}</span>
            <span>{t('Split', '分段时间')}</span>
            <span>{t('Total', '累计时间')}</span>
          </div>
          {laps
            .map((v, i) => (
              <div className="flex justify-between py-1" key={i}>
                <span>{i + 1}</span>
                <span>{format(v - (laps[i - 1] ?? 0), true)}</span>
                <span>{format(v, true)}</span>
              </div>
            ))
            .reverse()}
        </div>
      )}
    </>
  );
  return (
    <section
      aria-label={name || title}
      ref={root}
      className={panel + ' flex flex-col [&:fullscreen]:overflow-auto [&:fullscreen]:rounded-none'}
    >
      {!fallback && content}
      <Dialog
        open={fallback}
        onClose={() => setFallback(false)}
        labelledBy={'clock-' + id}
        className="flex h-full flex-col overflow-auto"
      >
        <h2 className="sr-only" id={'clock-' + id}>
          {title}
        </h2>
        {fallback && content}
      </Dialog>
    </section>
  );
}

export function TimerPage() {
  const next = useRef(3);
  const [clocks, setClocks] = useState<{ id: number; kind: Kind }[]>([
    { id: 1, kind: 'timer' },
    { id: 2, kind: 'watch' },
  ]);
  function add(kind: Kind) {
    const id = next.current++;
    setClocks([...clocks, { id, kind }]);
  }
  return (
    <ToolPage
      guide={t(
        'Edit each name or duration before starting. Reset to edit a countdown again. Laps show split and total times. Keep this page open. Background tabs may delay the chime, and leaving the page clears all timers.',
        '点击名称可重命名，重置倒计时后可修改时长。秒表记录每段用时及累计时间。请保持页面打开，后台标签页的提示音可能延迟，离开页面将清除所有计时。',
      )}
    >
      <div className="mb-4 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<PlusIcon size={14} />}
          onClick={() => add('timer')}
        >
          {t('Add timer', '添加倒计时')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<PlusIcon size={14} />}
          onClick={() => add('watch')}
        >
          {t('Add stopwatch', '添加秒表')}
        </Button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,23rem),1fr))] items-start gap-4">
        {clocks.map((c) => (
          <Clock
            key={c.id}
            {...c}
            remove={
              clocks.length > 1
                ? () => setClocks(clocks.filter((item) => item.id !== c.id))
                : undefined
            }
          />
        ))}
      </div>
    </ToolPage>
  );
}
