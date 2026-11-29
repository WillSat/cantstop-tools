import { cn } from '../../lib/utils';
import {
  CameraIcon,
  MicIcon,
  RecordIcon,
  SlidersIcon,
  StopIcon,
  UploadIcon,
} from '../icons';

interface SpectrogramToolbarProps {
  recording: boolean;
  micOn: boolean;
  settingsOpen: boolean;
  onToggleRecording: () => void;
  onToggleMic: () => void;
  onImport: () => void;
  onScreenshot: () => void;
  onToggleSettings: () => void;
}

const buttonBase =
  'flex h-8.5 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[11.5px] text-white/62 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20 disabled:pointer-events-none disabled:opacity-40';

export function SpectrogramToolbar({
  recording,
  micOn,
  settingsOpen,
  onToggleRecording,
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
          onClick={onToggleRecording}
          aria-pressed={recording}
          className={cn(
            buttonBase,
            'px-3',
            recording
              ? 'bg-[#b83f3f] text-white hover:bg-[#c94a4a]'
              : 'text-[#ff8a80] hover:text-[#ffb2aa]',
          )}
          title={recording ? '停止录制' : '开始录制'}
        >
          {recording ? <StopIcon size={15} /> : <RecordIcon size={15} />}
          <span>{recording ? '停止' : '录制'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleMic}
          aria-pressed={micOn}
          className={cn(
            buttonBase,
            micOn && 'bg-[#223d34] text-[#9fe0bc] hover:bg-[#29493e] hover:text-[#b7f0cf]',
          )}
          title={micOn ? '关闭麦克风' : '打开麦克风'}
        >
          <MicIcon size={15} />
          <span className="hidden md:inline">{micOn ? '关闭麦克风' : '麦克风'}</span>
        </button>

        <span className="mx-0.5 h-4 w-px bg-white/10" aria-hidden="true" />

        <button
          type="button"
          onClick={onImport}
          className={buttonBase}
          title="导入音频文件"
        >
          <UploadIcon size={15} />
          <span className="hidden sm:inline">导入音频</span>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onScreenshot}
          className={buttonBase}
          title="保存截图 PNG"
        >
          <CameraIcon size={15} />
          <span className="hidden lg:inline">截图</span>
        </button>

        <button
          type="button"
          onClick={onToggleSettings}
          aria-pressed={settingsOpen}
          className={cn(buttonBase, settingsOpen && 'bg-white/10 text-white hover:bg-white/12')}
          title="声谱图设置"
        >
          <SlidersIcon size={15} />
          <span className="hidden lg:inline">设置</span>
        </button>
      </div>
    </div>
  );
}
