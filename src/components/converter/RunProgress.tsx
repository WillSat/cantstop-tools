import type { ImageJob } from '../../hooks/useImageJobs';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { SpinnerIcon, StopIcon } from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

function conversionStageLabel(job: ImageJob): string {
  if (job.status === 'probing') return t('Reading image', '读取图片');
  if (job.status === 'queued') return t('Queued', '等待中');
  if (job.stage === 'decoding') return t('Decoding', '解码中');
  if (job.stage === 'encoding') return t('Encoding', '编码中');
  return t('Processing', '处理中');
}

interface RunProgressProps {
  isConverting: boolean;
  runProgress: { total: number; done: number };
  overallProgress: number;
  activeJob?: ImageJob;
  onCancel: () => void;
  /** `panel` sits under the queue header; `inline` sits under the settings convert button. */
  layout?: 'panel' | 'inline';
  className?: string;
}

/**
 * Overall conversion progress with a ≥36px Stop button. Rendered once per
 * viewport: in the queue panel on desktop and under the primary action on
 * mobile, so the control stays near the Start button without duplicating it.
 */
export function RunProgress({
  isConverting,
  runProgress,
  overallProgress,
  activeJob,
  onCancel,
  layout = 'panel',
  className,
}: RunProgressProps) {
  if (!isConverting) return null;
  const activeStage = activeJob ? conversionStageLabel(activeJob) : t('Preparing…', '准备中…');

  return (
    <div
      role="group"
      aria-label={t('Conversion progress', '转换进度')}
      className={cn(
        layout === 'panel'
          ? 'border-b border-line bg-sunken/40 px-5 py-4'
          : 'rounded-xl border border-line bg-sunken/50 px-3.5 py-3.5',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <SpinnerIcon size={13} className="shrink-0 text-accent" />
          <span className="text-[11.5px] text-ink">{t('Converting', '正在转换')}</span>
          <span className="font-mono text-[10.5px] tabular-nums text-faint">
            {runProgress.done} / {runProgress.total}
          </span>
        </div>
        <Button
          size="sm"
          variant={layout === 'inline' ? 'secondary' : 'ghost'}
          onClick={onCancel}
          icon={<StopIcon size={12} />}
          className="shrink-0"
          aria-label={t('Stop conversion', '停止转换')}
        >
          {t('Stop', '停止')}
        </Button>
      </div>
      <ProgressBar
        value={overallProgress}
        className="mt-2.5"
        label={t('Overall conversion progress', '总体转换进度')}
      />
      <div className="mt-2 flex items-center justify-between gap-3 text-[10.5px] text-faint">
        <span className="truncate" title={activeJob?.file.name}>
          {activeJob ? `${activeJob.file.name} · ${activeStage}` : t('Preparing…', '准备中…')}
        </span>
        <span className="shrink-0 font-mono tabular-nums">{Math.round(overallProgress)}%</span>
      </div>
    </div>
  );
}
