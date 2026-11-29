import type { Mode, OutputFormat } from '../../lib/formats';
import { MODE_META, OUTPUT_FORMAT_MAP } from '../../lib/formats';
import { formatBytes } from '../../lib/utils';
import { ChevronDownIcon } from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

interface MobileActionBarProps {
  count: number;
  totalBytes: number;
  format: OutputFormat;
  mode: Mode;
  quality: number;
  doneCount: number;
  needsConvertCount: number;
  isConverting: boolean;
  isZipping: boolean;
  overallProgress: number;
  runProgress: { total: number; done: number };
  onConvert: () => void;
  onDownloadAll: () => void;
  onCancel: () => void;
}

export function MobileActionBar({
  count,
  totalBytes,
  format,
  mode,
  quality,
  doneCount,
  needsConvertCount,
  isConverting,
  isZipping,
  overallProgress,
  runProgress,
  onConvert,
  onDownloadAll,
  onCancel,
}: MobileActionBarProps) {
  if (count === 0) return null;
  const spec = OUTPUT_FORMAT_MAP[format];

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="container-page py-3">
        {isConverting ? (
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-ink">
                正在转换
                <span className="ml-1.5 font-mono text-[10.5px] text-faint">
                  {runProgress.done} / {runProgress.total}
                </span>
              </span>
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full border border-line px-3 py-1.5 text-[11px] text-muted"
              >
                停止
              </button>
            </div>
            <ProgressBar value={overallProgress} className="mt-2.5" label="总体转换进度" />
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <a
              href="#export-settings"
              className="flex min-w-0 flex-1 flex-col justify-center rounded-xl border border-line bg-surface px-3 py-2"
            >
              <span className="flex items-center gap-1.5 text-[11px] text-ink">
                {spec.name} · {MODE_META[mode].label}
                {mode === 'lossy' ? <span className="font-mono text-[9.5px] text-faint">Q{quality}</span> : null}
                <ChevronDownIcon size={11} className="text-faint" />
              </span>
              <span className="mt-0.5 truncate text-[9.5px] text-faint">
                {count} 张 · {formatBytes(totalBytes)} · 点击调整设置
              </span>
            </a>

            {needsConvertCount === 0 && doneCount > 0 ? (
              <Button
                size="md"
                onClick={onDownloadAll}
                loading={isZipping}
                className="shrink-0"
              >
                下载 ZIP
              </Button>
            ) : (
              <Button
                size="md"
                onClick={onConvert}
                disabled={needsConvertCount === 0}
                className="shrink-0"
              >
                {needsConvertCount > 0
                  ? `转换 ${needsConvertCount} 张`
                  : '已完成'}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
