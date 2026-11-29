import { useRef } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useSpectrogram } from '../hooks/useSpectrogram';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { SpectrogramToolbar } from '../components/spectrogram/SpectrogramToolbar';
import { SpectrogramSettings } from '../components/spectrogram/SpectrogramSettings';
import { SpectrogramStatusBar } from '../components/spectrogram/SpectrogramStatusBar';
import { AlertIcon } from '../components/icons';
import { triggerDownload } from '../lib/utils';

export function SpectrogramPage() {
  const spectrogram = useSpectrogram();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const status = spectrogram.status;

  usePageMeta(
    '声谱图 · Cantstop Tools',
    '浏览器本地的实时频谱与滚动声谱图：麦克风录制或导入音频，对数频率、dBFS、峰值保持与峰值标注。',
  );

  const saveScreenshot = async () => {
    const blob = await spectrogram.captureScreenshot();
    if (!blob) return;
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, '-')
      .slice(0, 19);
    triggerDownload(blob, `spectrogram-${stamp}.png`);
    toast.push('截图已保存', 'success');
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title="声谱图" />

      <div className="mt-8 rounded-[26px] border border-white/10 bg-[#08090b] p-2.5 text-white shadow-[0_30px_80px_-50px_rgba(0,0,0,0.65)] sm:p-4">
        <SpectrogramToolbar
          recording={status.recording}
          micOn={status.source === 'mic'}
          settingsOpen={spectrogram.settingsOpen}
          onToggleRecording={spectrogram.toggleRecording}
          onToggleMic={spectrogram.toggleMic}
          onImport={() => fileInputRef.current?.click()}
          onScreenshot={() => void saveScreenshot()}
          onToggleSettings={spectrogram.toggleSettings}
        />

        {spectrogram.settingsOpen ? (
          <SpectrogramSettings
            settings={spectrogram.settings}
            maxFrequency={spectrogram.maxFrequency}
            onClose={spectrogram.toggleSettings}
            onChange={spectrogram.updateSettings}
            onResetMaxHold={spectrogram.resetMaxHold}
          />
        ) : null}

        <SpectrogramStatusBar
          status={status}
          settings={spectrogram.settings}
          onTogglePlayback={spectrogram.togglePlayback}
          onSeek={spectrogram.seekTo}
        />

        <div className="relative mt-3 h-[clamp(420px,54vw,580px)] overflow-hidden rounded-[18px] border border-white/[0.07] bg-[#08090b]">
          <canvas
            ref={spectrogram.canvasRef}
            role="img"
            aria-label="实时频谱与滚动声谱图，横轴为对数频率，纵轴为 dBFS"
            className="block h-full w-full"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-1.5 text-[9.5px] text-white/35">
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span className="flex items-center gap-1.5">
              <span className="h-px w-4 bg-[#ffd166]" />
              实时
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-px w-4 bg-[#b23e49]" />
              峰值保持
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-[#69b4ff]" />
              峰值
            </span>
          </div>
          <p>纵轴为 dBFS（相对满量程），不是声压级 SPL · 本地分析，不上传</p>
        </div>

        {spectrogram.error ? (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#b34a52]/25 bg-[#b34a52]/8 px-3 py-2.5 text-[10.5px] leading-relaxed text-[#ffb0a8]">
            <AlertIcon size={13} className="mt-0.5 shrink-0" />
            <span className="flex-1">{spectrogram.error}</span>
            <button
              type="button"
              onClick={spectrogram.clearError}
              className="text-white/40 transition-colors hover:text-white"
            >
              关闭
            </button>
          </div>
        ) : null}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.opus,.flac"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) spectrogram.importFile(file);
          event.target.value = '';
        }}
      />
    </div>
  );
}
