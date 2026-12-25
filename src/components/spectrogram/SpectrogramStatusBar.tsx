import type { SpectrogramStatus } from '../../lib/audio/SpectrogramEngine';
import type { SpectrogramSettings } from '../../lib/audio/spectrum';
import { PauseIcon, PlayIcon } from '../icons';
import { t } from '../../lib/i18n';

interface SpectrogramStatusBarProps {
  status: SpectrogramStatus;
  settings: SpectrogramSettings;
  busy: boolean;
  onTogglePlayback: () => void;
  onSeek: (ratio: number) => void;
}

function formatClock(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(
    Math.floor(safe % 60),
  ).padStart(2, '0')}`;
}

export function SpectrogramStatusBar({
  status,
  settings,
  busy,
  onTogglePlayback,
  onSeek,
}: SpectrogramStatusBarProps) {
  const isFile = status.source === 'file';
  const duration = status.duration || 0;
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;

  const metrics = [
    [t('Peak frequency', '峰值频率'), status.peak ? Math.round(status.peak.frequency) : '—', 'Hz'],
    [t('Peak level', '峰值电平'), status.peak?.db.toFixed(1) ?? '—', 'dBFS'],
    [t('Sample rate', '采样率'), status.sampleRate ? status.sampleRate / 1000 : '—', 'kHz'],
    [t('Time window', '时间窗口'), settings.historySeconds, 's'],
  ];
  return (
    <div className="border-b border-white/10 bg-[#182326]">
      <dl className="grid grid-cols-2 gap-y-3 py-4 sm:grid-cols-4">
        {metrics.map(([name, value, unit], index) => (
          <div
            key={name}
            className="border-white/10 px-4 even:border-l sm:not-first:border-l sm:px-[clamp(1rem,2vw,2rem)]"
          >
            <dt className="mb-1 text-xs text-[#bac8c9]">{name}</dt>
            <dd className="flex items-baseline gap-1.5 font-mono text-[clamp(1.125rem,1.8vw,1.75rem)] font-medium leading-tight tracking-tight">
              <span
                className={
                  index === 0 ? 'text-[#ffd166]' : index === 1 ? 'text-[#a9d2ff]' : 'text-white'
                }
              >
                {value}
              </span>
              <span className="text-xs tracking-normal text-[#bac8c9]">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      {isFile && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-white/10 px-4 py-2 text-xs text-white/85 sm:grid-cols-[auto_minmax(0,25%)_1fr_auto]">
          <button
            type="button"
            disabled={busy}
            onClick={onTogglePlayback}
            aria-label={
              status.playing ? t('Pause playback', '暂停播放') : t('Play audio', '播放音频')
            }
            className="row-span-2 flex size-9 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20 sm:row-span-1"
          >
            {status.playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
          </button>
          <span className="truncate" title={status.fileName ?? ''}>
            {status.fileName}
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            disabled={busy || !duration}
            value={progress}
            aria-label={t('Audio playback progress', '音频播放进度')}
            onChange={(event) => onSeek(Number(event.target.value))}
            className="spectrum-range col-span-2 col-start-2 row-start-2 min-w-0 w-full sm:col-auto sm:row-auto"
          />
          <span className="font-mono text-[11px] tabular-nums">
            {formatClock(status.currentTime)} / {formatClock(duration)}
          </span>
        </div>
      )}
    </div>
  );
}
