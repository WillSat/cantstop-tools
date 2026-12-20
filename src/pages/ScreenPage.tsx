import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Choices, panel, ToolPage } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { t } from '../lib/i18n';

function displayInfo() {
  const { width, height } = window.screen;
  const ratio = window.devicePixelRatio || 1;
  return { width, height, ratio, view: innerWidth + ' × ' + innerHeight };
}

function DisplayStats() {
  const [screen, setScreen] = useState(displayInfo);
  const [fps, setFps] = useState<number | null>(null);
  useEffect(() => {
    const resize = () => setScreen(displayInfo());
    window.addEventListener('resize', resize);
    let frame = 0,
      first = 0,
      count = 0;
    function measure(time: number) {
      if (!first || document.hidden) {
        first = time;
        count = 0;
      } else if (time - first >= 1500) {
        setFps(Math.round((1000 * (count + 1)) / (time - first)));
        first = time;
        count = 0;
      } else count++;
      frame = requestAnimationFrame(measure);
    }
    function reset() {
      first = 0;
      setFps(null);
    }
    document.addEventListener('visibilitychange', reset);
    frame = requestAnimationFrame(measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', reset);
    };
  }, []);
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {[
        [t('Screen · CSS px', '屏幕 · CSS px'), screen.width + ' × ' + screen.height],
        [t('Viewport · CSS px', '视口 · CSS px'), screen.view],
        [t('Pixel ratio', '设备像素比'), screen.ratio.toFixed(2) + '×'],
        [
          t('Browser frame rate', '浏览器帧率'),
          fps === null ? t('Measuring…', '测量中…') : '≈ ' + fps + ' fps',
        ],
      ].map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs text-muted">{name}</dt>
          <dd className="mt-1 font-mono text-base sm:text-lg">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Motion({ speed }: { speed: string }) {
  const track = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = track.current!;
    const animation = node.animate(
      [{ transform: 'translateX(-12%)' }, { transform: 'translateX(100%)' }],
      { duration: +speed, iterations: Infinity },
    );
    return () => animation.cancel();
  }, [speed]);
  return (
    <span ref={track} className="absolute inset-0 flex flex-col justify-evenly">
      {['#fff', '#141414', '#4bf2d3'].map((c) => (
        <span
          key={c}
          className="block h-[16%] w-[12%]"
          style={{
            background: 'repeating-linear-gradient(90deg,' + c + ' 0 12px,transparent 12px 16px)',
          }}
        />
      ))}
    </span>
  );
}

export default function ScreenPage() {
  const [custom, setCustom] = useState('#496858');
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [controls, setControls] = useState(true);
  const [fallback, setFallback] = useState(false);
  const [speed, setSpeed] = useState('3000');
  const stage = useRef<HTMLDivElement>(null);
  const patterns = [
    [
      t('White', '白色'),
      '#ffffff',
      t('Look for dark dots or uneven brightness.', '观察是否有暗点或亮度不均。'),
    ],
    [
      t('Black', '黑色'),
      '#000000',
      t('In a dim room, look for bright dots and edge glow.', '在较暗的房间内观察亮点和边缘漏光。'),
    ],
    [t('Red', '红色'), '#ff0000'],
    [t('Green', '绿色'), '#00ff00'],
    [t('Blue', '蓝色'), '#0000ff'],
    [
      t('Gray', '中灰'),
      '#808080',
      t('Check for tint or patchy areas.', '检查偏色、斑块和亮度均匀性。'),
    ],
    [
      t('Gradient', '渐变'),
      'linear-gradient(90deg,#000,#fff)',
      t('Look for abrupt bands in the ramp.', '观察黑白过渡中是否出现突兀色带。'),
    ],
    [
      t('Gray steps', '灰阶'),
      'linear-gradient(90deg,' +
        Array.from(
          { length: 16 },
          (_, i) => 'hsl(0 0% ' + (i / 15) * 100 + '%) ' + i * 6.25 + '% ' + (i + 1) * 6.25 + '%',
        ).join(',') +
        ')',
      t('Check whether adjacent steps appear distinct.', '观察相邻的 16 级灰阶能否区分。'),
    ],
    [
      t('Motion', '拖影'),
      '#777777',
      t('Follow the moving stripes and look for trails.', '视线跟随移动条纹，观察边缘拖影。'),
    ],
    [t('Custom', '自定义'), custom],
  ];
  const [name, background, tip] = patterns[index];
  const length = patterns.length;
  const motion = index === 8;
  function step(delta: number) {
    setIndex((v) => (v + length + delta) % length);
  }
  function close() {
    if (document.fullscreenElement && stage.current?.contains(document.fullscreenElement))
      void document.exitFullscreen().catch(() => {});
    setOpen(false);
  }
  async function launch() {
    flushSync(() => {
      setControls(true);
      setFallback(false);
      setOpen(true);
    });
    try {
      await stage.current!.requestFullscreen();
    } catch {
      setFallback(true);
    }
  }
  useEffect(() => {
    if (!open) return;
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((v) => (v + length + (e.key === 'ArrowRight' ? 1 : -1)) % length);
      }
      if (e.key === 'Tab') setControls(true);
    }
    const sync = () => {
      if (!document.fullscreenElement) setOpen(false);
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', key);
    };
  }, [open, length]);
  useEffect(() => {
    if (!open || !controls) return;
    const timer = window.setTimeout(() => setControls(false), 3200);
    return () => clearTimeout(timer);
  }, [open, index, controls]);
  const pattern = (
    <span className="absolute inset-0 overflow-hidden" style={{ background }}>
      {motion && <Motion speed={speed} />}
    </span>
  );
  return (
    <ToolPage
      guide={t(
        'Select a pattern and enter full screen. Tap to show or hide controls, use ← and → to change patterns or Esc to leave. If full screen is unavailable the test fills the browser window. Browser frame rate is sampled from animation callbacks and may differ from panel refresh rate. Zoom and OS scaling affect pixel readings.',
        '选择图案后进入全屏。轻触画面显示或隐藏控制栏，左右方向键切换，Esc 退出。不支持全屏时使用整个浏览器视口。帧率根据浏览器动画回调估算，可能与屏幕刷新率不同。浏览器和系统缩放会影响像素读数。',
      )}
    >
      <div className={panel + ' grid gap-5'}>
        <DisplayStats />
        <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]">
          <div className="relative aspect-video overflow-hidden rounded-xl border border-line">
            {!open && pattern}
          </div>
          <div className="grid gap-4">
            <div
              role="group"
              aria-label={t('Test pattern', '检测图案')}
              className="grid grid-cols-2 gap-2"
            >
              {patterns.map(([title, fill], i) => (
                <button
                  key={title}
                  aria-pressed={index === i}
                  className="flex min-h-11 items-center gap-2 rounded-xl border border-line px-2 text-sm aria-pressed:border-accent aria-pressed:bg-accent-soft"
                  onClick={() => setIndex(i)}
                >
                  <span
                    className="size-6 rounded-md border border-line"
                    style={{
                      background:
                        i === 8 ? 'repeating-linear-gradient(90deg,#444 0 4px,#fff 4px 6px)' : fill,
                    }}
                  />
                  {title}
                </button>
              ))}
            </div>
            {index === length - 1 && (
              <label className="flex items-center gap-3 text-sm">
                <input
                  type="color"
                  className="size-10"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                />
                {t('Custom color', '自定义颜色')} · {custom}
              </label>
            )}
            {motion && (
              <Choices
                name={t('Speed', '移动速度')}
                value={speed}
                onChange={setSpeed}
                items={[
                  ['6000', t('Slow', '慢速')],
                  ['3000', t('Medium', '中速')],
                  ['1500', t('Fast', '快速')],
                ]}
              />
            )}
            <p className="text-sm text-muted" aria-live="polite">
              {tip ||
                t(
                  'Look for dots that differ from the surrounding color.',
                  '寻找与周围颜色不同的像素点。',
                )}
            </p>
            <Button onClick={launch}>{t('Start full screen', '开始全屏检测')}</Button>
            <p className="text-xs leading-relaxed text-muted">
              {t(
                'Tap to toggle controls. Use ← → to switch, Esc to exit.',
                '轻触显隐控制栏，← → 切换，Esc 退出。',
              )}
            </p>
          </div>
        </div>
      </div>
      <Dialog open={open} onClose={close} labelledBy="pattern-name" dismissOnBackdrop={false}>
        <div
          ref={stage}
          className="fixed inset-0 isolate overflow-hidden"
          style={{ cursor: controls ? 'auto' : 'none' }}
        >
          <button
            type="button"
            className="absolute inset-0 size-full touch-manipulation focus-visible:outline-none"
            aria-label={t('Toggle controls', '显隐控制栏')}
            onClick={() => setControls((v) => !v)}
            style={{ cursor: 'inherit' }}
          >
            {pattern}
          </button>
          <div
            className="absolute inset-x-0 bottom-[10%] mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-3xl bg-surface p-2 shadow-float"
            style={{ visibility: controls ? 'visible' : 'hidden' }}
          >
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('Previous', '上一个')}
              onClick={() => step(-1)}
            >
              ←
            </Button>
            <span id="pattern-name" aria-live="polite" className="px-1 text-sm">
              {index + 1} / {length} · {name}
            </span>
            <Button
              variant="secondary"
              size="sm"
              aria-label={t('Next', '下一个')}
              onClick={() => step(1)}
            >
              →
            </Button>
            <Button size="sm" onClick={close}>
              {t('Exit', '退出')}
            </Button>
            {fallback && (
              <span className="w-full text-center text-xs text-muted">
                {t('Window mode', '窗口模式')}
              </span>
            )}
          </div>
        </div>
      </Dialog>
    </ToolPage>
  );
}
