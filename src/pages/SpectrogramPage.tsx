import { useRef, useState, type CSSProperties } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useSpectrogram } from '../hooks/useSpectrogram';
import { useToast } from '../components/ui/Toast';
import { ToolGuide } from '../components/common/ToolGuide';
import { SpectrogramToolbar } from '../components/spectrogram/SpectrogramToolbar';
import { SpectrogramSettings } from '../components/spectrogram/SpectrogramSettings';
import { SpectrogramStatusBar } from '../components/spectrogram/SpectrogramStatusBar';
import { Dialog } from '../components/ui/Dialog';
import { spectrumGradient } from '../lib/audio/spectrum';
import { createTestSweep } from '../lib/audio/testSweep';
import { AlertIcon, LockIcon, PlayIcon } from '../components/icons';
import { triggerDownload } from '../lib/utils';
import { t } from '../lib/i18n';

export function SpectrogramPage() {
  const spectrogram = useSpectrogram();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { status, settings, settingsOpen, busy, wide } = spectrogram;
  const [dragging, setDragging] = useState(false);
  const idle = status.source === 'idle';

  usePageMeta(
    t('Live Spectrogram · Cantstop Tools', '实时声谱图 · Cantstop Tools'),
    t(
      'A live spectrogram in the browser: microphone or imported audio, log frequency, dBFS, peak hold, peak labels and a scrolling spectrogram.',
      '浏览器本地的实时声谱图：麦克风或导入音频，对数频率、dBFS、峰值保持、峰值标注与滚动声谱图。',
    ),
  );

  const saveScreenshot = async () => {
    const blob = await spectrogram.captureScreenshot();
    if (!blob) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    triggerDownload(blob, `spectrogram-${stamp}.png`);
    toast.push(t('Screenshot saved', '截图已保存'), 'success');
  };

  const controls = (
    <SpectrogramSettings
      settings={settings}
      maxFrequency={spectrogram.maxFrequency}
      onClose={spectrogram.toggleSettings}
      onChange={spectrogram.updateSettings}
      onResetMaxHold={spectrogram.resetMaxHold}
    />
  );
  const live = status.source === 'mic' || status.playing;
  const sourceLabel = busy
    ? t('Connecting…', '正在连接…')
    : idle
      ? t('Standby', '待机')
      : status.source === 'mic'
        ? t('Mic live', '麦克风实时输入')
        : status.source === 'frozen'
          ? t('Frozen', '已定格')
          : status.playing
            ? t('Playing', '播放中')
            : status.currentTime >= status.duration
              ? t('Ended', '播放结束')
              : t('Paused', '已暂停');
  return (
    <div className="container-page tool-page">
      <div className="mb-4 grid items-center gap-4 md:mb-5 md:flex md:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="tool-title mb-0!">{t('Live Spectrogram', '实时声谱图')}</h1>
          <span
            role="status"
            className="flex items-center gap-2 rounded-full bg-sunken px-3 py-1.5 text-xs text-muted"
          >
            <span
              className={live ? 'size-2 rounded-full bg-accent' : 'size-2 rounded-full bg-faint'}
            />
            {sourceLabel}
          </span>
          {(status.source === 'frozen' || status.source === 'file') && (
            <button
              type="button"
              disabled={busy}
              onClick={spectrogram.clearSource}
              className="min-h-9 text-xs text-muted hover:text-ink hover:underline"
            >
              {t('Clear', '清空')}
            </button>
          )}
        </div>
        <SpectrogramToolbar
          micOn={status.source === 'mic'}
          busy={busy}
          idle={idle}
          settingsOpen={settingsOpen}
          onToggleMic={spectrogram.toggleMic}
          onImport={() => fileInputRef.current?.click()}
          onScreenshot={() => void saveScreenshot()}
          onToggleSettings={spectrogram.toggleSettings}
        />
      </div>
      {spectrogram.error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-xl bg-danger/10 px-4 py-2 text-sm text-danger"
        >
          <AlertIcon size={16} />
          <span className="flex-1">{spectrogram.error}</span>
          <button type="button" className="min-h-9 px-2" onClick={spectrogram.clearError}>
            {t('Dismiss', '关闭')}
          </button>
        </div>
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:gap-5">
        <div
          className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-[#111b1e] text-white shadow-panel"
          style={{ '--focus-color': '#ffd166' } as CSSProperties}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy && event.dataTransfer.types.includes('Files')) setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null))
              setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const file = event.dataTransfer.files[0];
            if (file) spectrogram.importFile(file);
          }}
        >
          <SpectrogramStatusBar
            status={status}
            settings={settings}
            busy={busy}
            onTogglePlayback={spectrogram.togglePlayback}
            onSeek={spectrogram.seekTo}
          />
          <div className="relative min-h-[clamp(320px,46svh,720px)] flex-1 lg:min-h-[clamp(320px,calc(100svh-390px),800px)]">
            <canvas
              ref={spectrogram.canvasRef}
              role="img"
              aria-label={t(
                'Live spectrum and scrolling spectrogram with log frequency on the horizontal axis and dBFS on the vertical axis',
                '实时频谱与滚动声谱图，横轴为对数频率，纵轴为 dBFS',
              )}
              className="absolute inset-0 block h-full w-full"
            />
            {idle && (
              <div className="absolute inset-x-0 top-[70%] flex -translate-y-1/2 flex-col items-center gap-3 pl-9 pr-3 text-center">
                <p className="text-sm font-medium text-white/90 sm:text-base">
                  {t('Use the mic or drop audio here', '开启麦克风，或拖入音频文件')}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => spectrogram.importFile(createTestSweep())}
                  className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#ffd166]/40 bg-[#ffd166]/10 px-4 text-[13px] text-[#ffd166] transition-colors hover:bg-[#ffd166]/20"
                >
                  <PlayIcon size={13} />
                  {t('Play test sweep', '播放扫频示例')}
                  <span className="font-mono text-xs">12 s</span>
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-white/10 px-4 py-4 text-xs text-white/85 sm:px-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-2">
                <span className="h-0.5 w-4 bg-[#ffd166]" />
                {t('Live', '实时')}
              </span>
              {settings.maxHold && (
                <span className="flex items-center gap-2">
                  <span className="h-0.5 w-4 bg-[#e76874]" />
                  {t('Peak hold', '峰值保持')}
                </span>
              )}
              <span className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-[#69b4ff]" />
                {t('Peaks', '峰值')}
              </span>
            </div>
            <div className="flex grow items-center gap-2 font-mono text-[11px] sm:max-w-xs">
              {settings.dbMin}
              <span
                className="h-2 min-w-20 flex-1 rounded-full ring-1 ring-white/15"
                style={{ background: spectrumGradient }}
              />
              {settings.dbMax} dBFS
            </div>
          </div>
          {dragging && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[22px] border-2 border-dashed border-[#ffd166] bg-black/80 text-[#ffd166]">
              {t('Drop to analyze audio', '松开以分析音频')}
            </div>
          )}
        </div>
        {wide ? (
          settingsOpen && (
            <aside className="w-[clamp(19rem,23vw,23rem)] shrink-0 rounded-[22px] border border-line bg-surface p-5 shadow-panel">
              {controls}
            </aside>
          )
        ) : (
          <Dialog
            open={settingsOpen}
            onClose={spectrogram.toggleSettings}
            labelledBy="spectrum-settings"
            className="max-h-[calc(100dvh-2rem)] max-w-sm overflow-y-auto"
          >
            {controls}
          </Dialog>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs leading-relaxed text-muted">
        <span className="inline-flex items-center gap-1.5">
          <LockIcon size={14} />
          {t('Audio stays on your device', '本地分析，音频不上传')}
        </span>
        <span>
          {t(
            'Log frequency (Hz) · Levels are relative to full scale (dBFS), not sound pressure (SPL).',
            '横轴为对数频率（Hz） · 电平为相对满量程（dBFS），不代表声压级（SPL）。',
          )}
        </span>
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

      <ToolGuide id="spectrogram" />
    </div>
  );
}
