import type { SpectrogramStatus } from '../../lib/audio/SpectrogramEngine';
import type { SpectrogramSettings } from '../../lib/audio/spectrum';
import { PauseIcon, PlayIcon } from '../icons';
import { t } from '../../lib/i18n';

interface SpectrogramStatusBarProps {
  status: SpectrogramStatus;
  settings: SpectrogramSettings;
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
  onTogglePlayback,
  onSeek,
}: SpectrogramStatusBarProps) {
  const isFile = status.source === 'file';
  const isMic = status.source === 'mic';
  const duration = status.duration || 0;
  const progress = duration > 0 ? Math.min(1, status.currentTime / duration) : 0;

  return (
    <div className="mt-3 px-1.5 text-xs text-white/70">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={
              isMic
                ? 'size-1.5 rounded-full bg-[#82d7a9]'
                : isFile && status.playing
                  ? 'size-1.5 rounded-full bg-[#ffd166]'
                  : 'size-1.5 rounded-full bg-white/40'
            }
          />
          <span>
            {isMic
              ? t('Microphone · live', '麦克风 · 实时')
              : isFile
                ? t('Audio file', '音频文件')
                : t('Waiting for input', '等待输入')}
          </span>
        </div>

        {isFile ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlayback}
              aria-label={
                status.playing ? t('Pause playback', '暂停播放') : t('Play audio', '播放音频')
              }
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/85 transition-colors hover:bg-white/16 hover:text-white"
            >
              {status.playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
            </button>
            <span className="min-w-0 flex-1 truncate text-white/80" title={status.fileName ?? ''}>
              {status.fileName}
            </span>
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-white/70">
              {formatClock(status.currentTime)} / {formatClock(duration)}
            </span>
          </div>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[10px] text-white/65">
          {status.sampleRate > 0 ? (
            <span className="hidden sm:inline">
              FFT {settings.fftSize} · {(status.sampleRate / 1000).toFixed(1)} kHz
            </span>
          ) : null}
        </div>
      </div>

      {(isMic || isFile) && (
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
          <span className="text-xs">{t('Strongest peak', '最强峰值')}</span>
          <span className="text-3xl font-medium tracking-tight text-white sm:text-4xl">
            {status.peak ? Math.round(status.peak.frequency) : '—'}{' '}
            <span className="text-sm">Hz</span>
          </span>
          <span className="font-mono text-xs text-[#a9d2ff]">
            {status.peak?.db.toFixed(1) ?? '—'} dBFS
          </span>
        </div>
      )}
      {isFile ? (
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          aria-label={t('Audio playback progress', '音频播放进度')}
          onChange={(event) => onSeek(Number(event.target.value))}
          className="spectrum-range mt-2 w-full"
        />
      ) : null}
    </div>
  );
}
