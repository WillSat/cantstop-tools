import { useId } from 'react';
import type { ImageJob } from '../../hooks/useImageJobs';
import { OUTPUT_FORMAT_MAP } from '../../lib/formats';
import { t } from '../../lib/i18n';
import { baseName, cn, formatBytes, formatDimensions } from '../../lib/utils';
import { DownloadIcon, DownloadTrayIcon } from '../icons';
import { Button } from '../ui/Button';

interface OutputPanelProps {
  jobs: ImageJob[];
  isZipping: boolean;
  onDownload: (job: ImageJob) => void;
  onDownloadAll: () => void;
}

export function OutputPanel({ jobs, isZipping, onDownload, onDownloadAll }: OutputPanelProps) {
  const headingId = useId();
  const results = jobs.filter((job) => job.result);
  if (results.length === 0) return null;

  const totalBytes = results.reduce((sum, job) => sum + (job.result?.size ?? 0), 0);
  const hasStale = results.some((job) => job.stale);

  return (
    <section
      data-results-section=""
      tabIndex={-1}
      aria-labelledby={headingId}
      className="scroll-mt-24 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <h2 id={headingId} className="text-[13px] font-medium text-ink">
            {t('Converted images', '转换结果')}
          </h2>
          <span className="rounded-full bg-sunken px-2 py-0.5 font-mono text-[9.5px] tabular-nums text-muted">
            {results.length} · {formatBytes(totalBytes)}
          </span>
          {hasStale ? (
            <span className="rounded-full bg-warn/10 px-1.5 py-0.5 text-[9px] text-warn">
              {t('Settings changed', '含旧设置结果')}
            </span>
          ) : null}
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

      <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
        {results.map((job) => {
          const result = job.result!;
          const spec = OUTPUT_FORMAT_MAP[result.format];
          const fileName = `${baseName(job.file.name)}.${spec.ext}`;
          return (
            <article
              key={job.id}
              className={cn(
                'group flex min-w-0 flex-col overflow-hidden rounded-xl border bg-surface transition-colors duration-200',
                job.stale ? 'border-warn/30' : 'border-line hover:border-line-strong',
              )}
            >
              <div className="checkerboard relative flex aspect-[4/3] items-center justify-center overflow-hidden p-2">
                <img
                  src={result.url}
                  alt={t(`Converted ${fileName}`, `转换结果 ${fileName}`)}
                  className="max-h-full max-w-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
                <span className="absolute left-2 top-2 rounded-full bg-surface/90 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-muted backdrop-blur-sm">
                  {spec.name}
                </span>
              </div>
              <div className="flex flex-1 flex-col px-2.5 pb-2.5 pt-1">
                <p className="truncate text-[11px] font-medium text-ink" title={fileName}>
                  {fileName}
                </p>
                <p className="mt-0.5 font-mono text-[9px] text-faint">
                  {[formatDimensions(result.width, result.height), formatBytes(result.size)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {job.stale ? (
                  <p className="mt-1 text-[9px] text-warn">
                    {t('Converted with previous settings', '使用旧设置转换')}
                  </p>
                ) : null}
                <Button
                  size="sm"
                  variant="secondary"
                  className="mt-2 w-full"
                  icon={<DownloadIcon size={13} />}
                  aria-label={t(`Download ${fileName}`, `下载 ${fileName}`)}
                  onClick={() => onDownload(job)}
                >
                  {t('Download', '下载')}
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
