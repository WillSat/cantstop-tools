import { useId } from 'react';
import type { ImageJob, QueueStats } from '../../hooks/useImageJobs';
import { sourceLabel } from '../../lib/formats';
import { t } from '../../lib/i18n';
import { formatBytes, formatDimensions } from '../../lib/utils';
import { CheckIcon, CloseIcon, DownloadTrayIcon, InfoIcon, SpinnerIcon } from '../icons';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { ProgressBar } from '../ui/ProgressBar';
import { RunProgress } from './RunProgress';

interface QueuePanelProps {
  jobs: ImageJob[];
  stats: QueueStats;
  isConverting: boolean;
  isZipping: boolean;
  overallProgress: number;
  runProgress: { total: number; done: number };
  activeJob?: ImageJob;
  onRemove: (id: string) => void;
  onClear: () => void;
  onDownloadSources: () => void;
  onCancel: () => void;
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

function JobRow({ job, onRemove }: { job: ImageJob; onRemove: (id: string) => void }) {
  const busy = job.status === 'converting' || job.status === 'queued';
  const removeHint = busy
    ? t('Stop the conversion before removing this image.', '请先停止转换，再移除这张图片。')
    : t('Remove this image', '移除这张图片');

  return (
    <li
      data-job-status={job.status}
      className="group relative flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-sunken/30 sm:px-5"
    >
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

        <div className="mt-0.5 flex items-center gap-x-2 whitespace-nowrap text-[10.5px] text-faint">
          <span className="font-mono tracking-[0.04em]">{sourceLabel(job.source)}</span>
          {formatDimensions(job.width, job.height) ? (
            <>
              <span aria-hidden="true" className="hidden sm:inline">
                ·
              </span>
              <span className="hidden tabular-nums sm:inline">
                {formatDimensions(job.width, job.height)}
              </span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{formatBytes(job.file.size)}</span>
        </div>

        {/* Reserved height keeps row height stable across statuses so the
            progress and Stop controls do not jump while images finish. */}
        <div className="mt-1.5 flex min-h-[20px] items-center">
          {job.status === 'converting' ? (
            <div className="flex w-full items-center gap-2.5">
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
          ) : job.status === 'queued' ? (
            <div className="flex items-center gap-1.5 text-[10px] text-faint">
              <SpinnerIcon size={11} />
              {t('Waiting to process', '正在等待处理')}
            </div>
          ) : job.status === 'probing' ? (
            <div className="flex items-center gap-1.5 text-[10px] text-faint">
              <SpinnerIcon size={11} />
              {t('Reading image info', '正在读取图片信息')}
            </div>
          ) : job.status === 'done' ? (
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <CheckIcon size={11} className="text-accent" />
              {t('Converted', '已转换')}
            </span>
          ) : job.status === 'error' ? (
            <p className="flex items-start gap-1.5 text-[10.5px] leading-snug text-danger">
              <InfoIcon size={12} className="mt-px shrink-0" />
              <span className="line-clamp-2" title={job.error}>
                {job.error ?? t('Processing failed', '处理失败')}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center self-center">
        <IconButton
          label={t(`Remove ${job.file.name}`, `移除 ${job.file.name}`)}
          title={removeHint}
          size="sm"
          tone="danger"
          disabled={busy}
          onClick={() => onRemove(job.id)}
        >
          <CloseIcon size={15} />
        </IconButton>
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
  onRemove,
  onClear,
  onDownloadSources,
  onCancel,
}: QueuePanelProps) {
  const clearHintId = useId();

  return (
    <section
      aria-label={t('Image queue', '图片队列')}
      className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
    >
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
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={onClear}
            disabled={isConverting}
            title={
              isConverting
                ? t('Stop the conversion before clearing the list.', '请先停止转换，再清空列表。')
                : undefined
            }
            aria-describedby={isConverting ? clearHintId : undefined}
          >
            {t('Clear list', '清空列表')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<DownloadTrayIcon size={13} />}
            loading={isZipping}
            disabled={jobs.length === 0}
            title={t('Download the source files without converting', '不转换，直接下载原文件')}
            onClick={onDownloadSources}
          >
            {t('Direct download', '直接下载')}
          </Button>
        </div>
      </div>
      {isConverting ? (
        <span id={clearHintId} className="sr-only">
          {t('Stop the conversion before clearing the list.', '请先停止转换，再清空列表。')}
        </span>
      ) : null}

      {/* Overall progress lives under the settings action on mobile instead. */}
      <RunProgress
        isConverting={isConverting}
        runProgress={runProgress}
        overallProgress={overallProgress}
        activeJob={activeJob}
        onCancel={onCancel}
        className="hidden lg:block"
      />

      <ul className="divide-y divide-line">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} onRemove={onRemove} />
        ))}
      </ul>
    </section>
  );
}
