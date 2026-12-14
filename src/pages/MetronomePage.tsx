import { useEffect } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useMetronome } from '../hooks/useMetronome';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { TempoControl } from '../components/metronome/TempoControl';
import { SoundPicker } from '../components/metronome/SoundPicker';
import { AlertIcon, PlayIcon, StopIcon } from '../components/icons';
import { cn } from '../lib/utils';
import { t } from '../lib/i18n';

export function MetronomePage() {
  const metronome = useMetronome();
  const { toggle } = metronome;

  usePageMeta(
    t('Metronome · Cantstop Tools', '节拍器 · Cantstop Tools'),
    t(
      'A metronome in the browser: BPM or seconds per beat, three preset sounds and steady Web Audio timing.',
      '浏览器本地节拍器：BPM 或秒 / 拍两种单位，三种预设音效，基于 Web Audio 的稳定节拍。',
    ),
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      void toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Metronome', '节拍器')} />

      <div className="mx-auto mt-8 max-w-[700px]">
        <section className="rounded-[28px] border border-line bg-surface p-6 shadow-panel sm:p-8">
          <TempoControl
            unit={metronome.unit}
            seconds={metronome.seconds}
            bpm={metronome.bpm}
            pulse={metronome.pulse}
            isRunning={metronome.isRunning}
            bpmMin={metronome.bpmMin}
            bpmMax={metronome.bpmMax}
            secondsMin={metronome.secondsMin}
            secondsMax={metronome.secondsMax}
            onUnitChange={metronome.setUnit}
            onBpmChange={metronome.setBpm}
            onSecondsChange={metronome.setSeconds}
          />

          <div className="mt-8 border-t border-line pt-6">
            <SoundPicker sound={metronome.sound} onSelect={metronome.selectSound} />
          </div>

          <button
            type="button"
            onClick={() => void metronome.toggle()}
            className={cn(
              'mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14px] font-medium transition-[background-color,color,opacity,transform] duration-200 active:translate-y-px',
              metronome.isRunning
                ? 'bg-danger text-paper hover:bg-danger/90'
                : 'bg-ink text-paper hover:bg-ink-soft',
            )}
          >
            {metronome.isRunning ? <StopIcon size={16} /> : <PlayIcon size={16} />}
            {metronome.isRunning ? t('Stop', '停止') : t('Start', '开始')}
          </button>

          <p className="mt-3 text-center text-[10px] text-faint">
            {t(
              'Space to start / stop · sound synthesized locally',
              '空格键 开始 / 停止 · 声音在本地合成',
            )}
          </p>
        </section>

        {metronome.error ? (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-2.5 text-[11px] leading-relaxed text-danger"
          >
            <AlertIcon size={13} className="mt-0.5 shrink-0" />
            {metronome.error}
          </div>
        ) : null}

        <ToolGuide id="metronome" />
      </div>
    </div>
  );
}
