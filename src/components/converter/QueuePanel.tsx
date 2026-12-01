import type { ImageJob, QueueStats } from '../../hooks/useImageJobs';
import { OUTPUT_FORMAT_MAP, sourceLabel } from '../../lib/formats';
import { t } from '../../lib/i18n';
import {
  cn,
  formatBytes,
  formatDimensions,
  sizeDelta,
} from '../../lib/utils';
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  DownloadTrayIcon,
  InfoIcon,
  SpinnerIcon,
  StopIcon,
} from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

interface QueuePanelProps {
  jobs: ImageJob[];
  stats: QueueStats;
  isConverting: boolean;
  isZipping: boolean;
  overallProgress: number;
  runProgress: { total: number; done: number };
  activeJob?: ImageJob;
  hasStaleResults?: boolean;
  onRemove: (id: string) => void;
  onClear: () => void;
  onDownload: (job: ImageJob) => void;
  onDownloadAll: () => void;
  onCancel: () => void;
}

function stageLabel(job: ImageJob): string {
  if (job.status === 'probing') return t('Reading image', '读取图片');
  if (job.status === 'queued') return t('Queued', '等待中');
  if (job.stage === 'decoding') return t('Decoding', '解码中');
  if (job.stage === 'encoding') return t('Encoding', '编码中');
  return t('Processing', '处理中');
}

function DeltaBadge({ input, output }: { input: number; output: number }) {
  const delta = sizeDelta(input, output);
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-1.5 py-[1px] font-mono text-[9.5px] tabular-nums',
        delta.direction === 'smaller' && 'bg-accent-soft text-accent',
        delta.direction === 'larger' && 'bg-warn/10 text-warn',
        delta.direction === 'equal' && 'bg-sunken text-faint',
      )}
    >
      {delta.label}
    </span>
  );
}

function Thumbnail({ job }: { job: ImageJob }) {
  return (
    <div className="checkerboard relative size-12 shrink-0 overflow-hidden rounded-[11px] border border-line">
      {job.thumbnail ? (
        <img
          src={job.thumbnail}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      ) : (
        <>
          {job.status === 'probing' ? (
            <span className="absolute inset-0 overflow-hidden bg-sunken">
              <span className="progress-indeterminate absolute inset-0">
                <span className="absolute inset-y-0 w-1/2 animate-[shimmer_1.4s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              </span>
            </span>
          ) : (
            <span className="flex size-full items-center justify-center bg-sunken font-mono text-[9px] tracking-[0.06em] text-faint">
              {sourceLabel(job.source)}
            </span>
          )}
        </>
      )}

      {job.status === 'done' ? (
        <span className="absolute bottom-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-accent text-accent-contrast ring-2 ring-surface">
          <CheckIcon size={9} />
        </span>
      ) : null}
    </div>
  );
}

function JobRow({
  job,
  onRemove,
  onDownload,
}: {
  job: ImageJob;
  onRemove: (id: string) => void;
  onDownload: (job: ImageJob) => void;
}) {
  const result = job.result;
  const spec = result ? OUTPUT_FORMAT_MAP[result.format] : null;
  const busy = job.status === 'converting' || job.status === 'queued';

  return (
    <li className="group relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-sunken/30 sm:px-5">
      <Thumbnail job={job} />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[12.5px] font-medium text-ink" title={job.file.name}>
            {job.file.name}
          </p>
          {job.stale ? (
            <span className="shrink-0 rounded-full bg-warn/10 px-1.5 py-[1px] text-[9px] text-warn">
              {t('Settings changed', '设置已更新')}
            </span>
          ) : null}
        </div>

        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-faint">
          <span className="font-mono tracking-[0.04em]">{sourceLabel(job.source)}</span>
          {formatDimensions(job.width, job.height) ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatDimensions(job.width, job.height)}</span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatBytes(job.file.size)}</span>

          {result && spec ? (
            <>
              <span className="text-line-strong" aria-hidden="true">
                →
              </span>
              <span className="font-mono text-[9.5px] text-muted">{spec.name}</span>
              <span className="tabular-nums text-ink-soft">{formatBytes(result.size)}</span>
              <DeltaBadge input={job.file.size} output={result.size} />
            </>
          ) : null}
        </div>

        {job.status === 'converting' ? (
          <div className="mt-2 flex items-center gap-2.5">
            <ProgressBar
              indeterminate
              className="max-w-[140px]"
              label={t(`${job.file.name} conversion progress`, `${job.file.name} 转换进度`)}
            />
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="size-1.5 rounded-full bg-accent pulse-dot" aria-hidden="true" />
              {job.stage === 'encoding' ? t('Encoding', '编码中') : t('Decoding', '解码中')}
            </span>
          </div>
        ) : null}

        {job.status === 'queued' ? (
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-faint">
            <SpinnerIcon size={11} />
            {t('Waiting to process', '正在等待处理')}
          </div>
        ) : null}

        {job.status === 'probing' ? (
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-faint">
            <SpinnerIcon size={11} />
            {t('Reading image info', '正在读取图片信息')}
          </div>
        ) : null}

        {job.status === 'error' ? (
          <p className="mt-1.5 flex items-start gap-1.5 text-[10.5px] leading-snug text-danger">
            <InfoIcon size={12} className="mt-px shrink-0" />
            <span className="line-clamp-2" title={job.error}>
              {job.error ?? t('Processing failed', '处理失败')}
            </span>
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-0.5 self-center">
        {result ? (
          <button
            type="button"
            onClick={() => onDownload(job)}
            aria-label={t(`Download ${job.file.name}`, `下载 ${job.file.name}`)}
            title={t('Download converted image', '下载转换结果')}
            className="flex size-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            <DownloadIcon size={15} />
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => onRemove(job.id)}
          disabled={busy}
          aria-label={t(`Remove ${job.file.name}`, `移除 ${job.file.name}`)}
          title={t('Remove this image', '移除这张图片')}
          className="flex size-8 items-center justify-center rounded-full text-faint transition-colors hover:bg-danger/10 hover:text-danger disabled:pointer-events-none disabled:opacity-30"
        >
          <CloseIcon size={15} />
        </button>
      </div>
    </li>
  );
}

export function QueuePanel({
  jobs,
  stats,
  isConverting,
  isZipping,
  overallProgress,
  runProgress,
  activeJob,
  hasStaleResults = false,
  onRemove,
  onClear,
  onDownload,
  onDownloadAll,
  onCancel,
}: QueuePanelProps) {
  const savings = stats.savings;
  const activeStage = activeJob ? stageLabel(activeJob) : t('Processing', '处理中');

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[13px] font-medium text-ink">{t('Images', '图片')}</h2>
          <span className="rounded-full bg-sunken px-2 py-0.5 font-mono text-[9.5px] tabular-nums text-muted">
            {t(
              `${stats.totalCount} image${stats.totalCount === 1 ? '' : 's'}`,
              `${stats.totalCount} 张`,
            )}{' '}
            · {formatBytes(stats.totalBytes)}
          </span>
        </div>
        <button
          type="button"
          onClick={onClear}
          disabled={isConverting}
          className="text-[11px] text-faint transition-colors hover:text-danger disabled:pointer-events-none disabled:opacity-40"
        >
          {t('Clear list', '清空列表')}
        </button>
      </div>

      {isConverting ? (
        <div className="border-b border-line bg-sunken/40 px-5 py-4">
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
              variant="ghost"
              onClick={onCancel}
              icon={<StopIcon size={12} />}
              className="shrink-0"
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
      ) : null}

      {!isConverting && stats.doneCount > 0 ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-accent-soft/30 px-5 py-3.5"
          role="status"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <span className="flex items-center gap-1.5 text-success">
              <CheckIcon size={12} />
              {t(`Completed ${stats.doneCount}`, `已完成 ${stats.doneCount} 张`)}
            </span>
            {hasStaleResults ? (
              <span className="rounded-full bg-warn/10 px-1.5 py-[1px] text-[9px] text-warn">
                {t('Stale results', '含旧设置结果')}
              </span>
            ) : null}
            <span className="text-faint">
              {formatBytes(stats.doneInputBytes)} →{' '}
              <span className="text-ink-soft">{formatBytes(stats.doneOutputBytes)}</span>
            </span>
            <span
              className={cn(
                'rounded-full px-1.5 py-[1px] font-mono text-[9.5px] tabular-nums',
                savings >= 0 ? 'bg-accent-soft text-accent' : 'bg-warn/10 text-warn',
              )}
            >
              {savings >= 0 ? t('Saved', '节省') : t('Grew', '增加')}{' '}
              {Math.abs(savings * 100).toFixed(0)}%
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={onDownloadAll}
            loading={isZipping}
            icon={<DownloadTrayIcon size={13} />}
          >
            {t('Download all as ZIP', '下载全部 ZIP')}
          </Button>
        </div>
      ) : null}

      <ul className="divide-y divide-line">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} onRemove={onRemove} onDownload={onDownload} />
        ))}
      </ul>
    </section>
  );
}
