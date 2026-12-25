import { t } from '../../lib/i18n';
import { CameraIcon, MicIcon, SlidersIcon, UploadIcon } from '../icons';
import { Button } from '../ui/Button';

interface SpectrogramToolbarProps {
  micOn: boolean;
  busy: boolean;
  idle: boolean;
  settingsOpen: boolean;
  onToggleMic: () => void;
  onImport: () => void;
  onScreenshot: () => void;
  onToggleSettings: () => void;
}

export function SpectrogramToolbar({
  micOn,
  busy,
  idle,
  settingsOpen,
  onToggleMic,
  onImport,
  onScreenshot,
  onToggleSettings,
}: SpectrogramToolbarProps) {
  const micLabel = micOn
    ? t('Turn off microphone', '关闭麦克风')
    : t('Turn on microphone', '打开麦克风');
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <Button
        size="sm"
        className="gap-1! px-2.5! sm:gap-2! sm:px-4!"
        variant={micOn ? 'danger' : 'primary'}
        disabled={busy}
        onClick={onToggleMic}
        aria-pressed={micOn}
        aria-label={micLabel}
        title={micLabel}
        icon={<MicIcon size={16} />}
      >
        {micOn ? t('Stop', '关闭') : t('Mic', '麦克风')}
      </Button>
      <Button
        size="sm"
        className="gap-1! px-2.5! sm:gap-2! sm:px-4!"
        variant="secondary"
        onClick={onImport}
        disabled={busy}
        aria-label={t('Import audio file', '导入音频文件')}
        icon={<UploadIcon size={15} />}
      >
        <span className="sm:hidden">{t('Import', '导入')}</span>
        <span className="hidden sm:inline">{t('Import audio', '导入音频')}</span>
      </Button>
      <span className="ml-auto sm:mx-1 sm:h-5 sm:w-px sm:bg-line-strong" />
      <Button
        size="sm"
        variant="ghost"
        className="max-sm:w-9 max-sm:px-0!"
        disabled={idle || busy}
        onClick={onScreenshot}
        aria-label={t('Save screenshot as PNG', '保存截图 PNG')}
        title={t('Save screenshot as PNG', '保存截图 PNG')}
        icon={<CameraIcon size={17} />}
      >
        <span className="hidden sm:inline">{t('Screenshot', '截图')}</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="max-sm:w-9 max-sm:px-0! aria-expanded:bg-accent-soft aria-expanded:text-accent"
        onClick={onToggleSettings}
        aria-expanded={settingsOpen}
        aria-label={t('Spectrogram settings', '声谱图设置')}
        title={t('Spectrogram settings', '声谱图设置')}
        icon={<SlidersIcon size={16} />}
      >
        <span className="hidden sm:inline">{t('Settings', '设置')}</span>
      </Button>
    </div>
  );
}
