import { ChevronDownIcon } from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

interface MobileCropBarProps {
  formatLabel: string;
  outputWidth: number;
  outputHeight: number;
  isExporting: boolean;
  stageLabel: string | null;
  disabled: boolean;
  onExport: () => void;
}

export function MobileCropBar({
  formatLabel,
  outputWidth,
  outputHeight,
  isExporting,
  stageLabel,
  disabled,
  onExport,
}: MobileCropBarProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="container-page py-3">
        <div className="flex items-center gap-3">
          <a
            href="#crop-settings"
            className="flex min-w-0 flex-1 flex-col justify-center rounded-xl border border-line bg-surface px-3 py-2"
          >
            <span className="flex items-center gap-1.5 font-mono text-[10.5px] tabular-nums text-ink">
              {formatLabel} · {outputWidth} × {outputHeight}
              <ChevronDownIcon size={11} className="text-faint" />
            </span>
            <span className="mt-0.5 h-3 truncate text-[9.5px] text-faint" aria-live="polite">
              {isExporting ? stageLabel ?? '正在导出' : ''}
            </span>
          </a>
          <Button
            size="md"
            className="shrink-0"
            loading={isExporting}
            disabled={disabled}
            onClick={onExport}
          >
            导出
          </Button>
        </div>
        {isExporting ? <ProgressBar indeterminate className="mt-2" /> : null}
      </div>
    </div>
  );
}
