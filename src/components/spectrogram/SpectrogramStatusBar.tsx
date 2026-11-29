import type { SpectrogramStatus } from '../../lib/audio/SpectrogramEngine';
import type { SpectrogramSettings } from '../../lib/audio/spectrum';
import { PauseIcon, PlayIcon } from '../icons';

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
  const recordingExtension = status.recordingMime?.includes('mp4') ? 'm4a' : 'webm';

  return (
    <div className="mt-3 px-1.5 text-[10.5px] text-white/48">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={
              status.recording
                ? 'size-1.5 animate-pulse rounded-full bg-[#ff6b62]'
                : isMic
                  ? 'size-1.5 rounded-full bg-[#82d7a9]'
                  : isFile && status.playing
                    ? 'size-1.5 rounded-full bg-[#ffd166]'
                    : 'size-1.5 rounded-full bg-white/25'
            }
          />
          <span>
            {status.recording
              ? `录制中 ${formatClock(status.recordingSeconds)}`
              : isMic
                ? '麦克风 · 实时'
                : isFile
                  ? '音频文件'
                  : '等待输入'}
          </span>
        </div>

        {isFile ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlayback}
              aria-label={status.playing ? '暂停播放' : '播放音频'}
              className="flex size-6 shrink-0 items-center justify-center rounded-full bg-white/8 text-white/75 transition-colors hover:bg-white/14 hover:text-white"
            >
              {status.playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
            </button>
            <span className="min-w-0 flex-1 truncate text-white/62" title={status.fileName ?? ''}>
              {status.fileName}
            </span>
            <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-white/38">
              {formatClock(status.currentTime)} / {formatClock(duration)}
            </span>
          </div>
        ) : null}

        <div className="ml-auto flex shrink-0 items-center gap-3 font-mono text-[9px] text-white/28">
          {status.recordingUrl ? (
            <a
              href={status.recordingUrl}
              download={`spectrogram-recording.${recordingExtension}`}
              className="text-white/48 underline decoration-white/20 underline-offset-2 transition-colors hover:text-white"
            >
              下载录音
            </a>
          ) : null}
          {status.sampleRate > 0 ? (
            <span className="hidden sm:inline">
              FFT {settings.fftSize} · {(status.sampleRate / 1000).toFixed(1)} kHz
            </span>
          ) : null}
        </div>
      </div>

      {isFile ? (
        <input
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={progress}
          aria-label="音频播放进度"
          onChange={(event) => onSeek(Number(event.target.value))}
          className="mt-2 h-1 w-full accent-[#ffd166]"
        />
      ) : null}
    </div>
  );
}
