import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { CameraIcon, MicIcon, SlidersIcon, UploadIcon } from '../icons';

interface SpectrogramToolbarProps {
  micOn: boolean;
  settingsOpen: boolean;
  onToggleMic: () => void;
  onImport: () => void;
  onScreenshot: () => void;
  onToggleSettings: () => void;
}

const buttonBase =
  'flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[11.5px] text-white/80 transition-colors hover:bg-white/8 hover:text-white disabled:pointer-events-none disabled:opacity-40';

export function SpectrogramToolbar({
  micOn,
  settingsOpen,
  onToggleMic,
  onImport,
  onScreenshot,
  onToggleSettings,
}: SpectrogramToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-full border border-white/10 bg-[#141519] p-1.5 shadow-[0_12px_30px_-24px_rgba(0,0,0,0.9)]">
      <div className="flex min-w-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onToggleMic}
          aria-pressed={micOn}
          aria-label={
            micOn ? t('Turn off microphone', '关闭麦克风') : t('Turn on microphone', '打开麦克风')
          }
          className={cn(
            buttonBase,
            micOn && 'bg-[#223d34] text-[#9fe0bc] hover:bg-[#29493e] hover:text-[#b7f0cf]',
          )}
          title={
            micOn ? t('Turn off microphone', '关闭麦克风') : t('Turn on microphone', '打开麦克风')
          }
        >
          <MicIcon size={15} />
          <span className="hidden md:inline">
            {micOn ? t('Turn off mic', '关闭麦克风') : t('Microphone', '麦克风')}
          </span>
        </button>

        <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />

        <button
          type="button"
          onClick={onImport}
          aria-label={t('Import audio file', '导入音频文件')}
          className={buttonBase}
          title={t('Import audio file', '导入音频文件')}
        >
          <UploadIcon size={15} />
          <span className="hidden sm:inline">{t('Import audio', '导入音频')}</span>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onScreenshot}
          aria-label={t('Save screenshot as PNG', '保存截图 PNG')}
          className={buttonBase}
          title={t('Save screenshot as PNG', '保存截图 PNG')}
        >
          <CameraIcon size={15} />
          <span className="hidden lg:inline">{t('Screenshot', '截图')}</span>
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          aria-pressed={settingsOpen}
          aria-label={t('Spectrogram settings', '声谱图设置')}
          className={cn(buttonBase, settingsOpen && 'bg-white/10 text-white hover:bg-white/12')}
          title={t('Spectrogram settings', '声谱图设置')}
        >
          <SlidersIcon size={15} />
          <span className="hidden lg:inline">{t('Settings', '设置')}</span>
        </button>
      </div>
    </div>
  );
}
