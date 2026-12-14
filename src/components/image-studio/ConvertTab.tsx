import { useEffect, useRef, useState } from 'react';
import { useImageJobs } from '../../hooks/useImageJobs';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { t } from '../../lib/i18n';
import { FileDropzone } from '../common/FileDropzone';
import { QueuePanel } from '../converter/QueuePanel';
import { OutputPanel } from '../converter/OutputPanel';
import { SettingsPanel } from '../converter/SettingsPanel';
import type { ImageHandoff } from './types';

interface ConvertTabProps {
  active: boolean;
  handoff: ImageHandoff | null;
}

export function ConvertTab({ active, handoff }: ConvertTabProps) {
  const queue = useImageJobs();
  const { addFiles, convertAll, needsConvertCount, isConverting } = queue;
  const lastHandoff = useRef<number | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const wasConvertingRef = useRef(false);
  const announcedRunRef = useRef<object | null>(null);
  const [announcement, setAnnouncement] = useState('');

  useWindowPaste(addFiles, active);

  useEffect(() => {
    if (!handoff || lastHandoff.current === handoff.id) return;
    lastHandoff.current = handoff.id;
    addFiles(handoff.files, { allowDuplicates: true });
  }, [handoff, addFiles]);

  useEffect(() => {
    if (!active) return;
    const prevent = (event: DragEvent) => {
      event.preventDefault();
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        if (needsConvertCount > 0 && !isConverting) {
          event.preventDefault();
          void convertAll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, needsConvertCount, isConverting, convertAll]);

  // Announce progress and completion, and on compact viewports bring the
  // finished results into view so Download is immediately discoverable.
  useEffect(() => {
    if (queue.isConverting) {
      wasConvertingRef.current = true;
      setAnnouncement(
        t(
          `Converting ${queue.runProgress.done} of ${queue.runProgress.total} images.`,
          `正在转换：${queue.runProgress.done} / ${queue.runProgress.total} 张。`,
        ),
      );
      return;
    }
    if (!wasConvertingRef.current) return;
    const run = queue.lastRun;
    if (!run || announcedRunRef.current === run) return;
    wasConvertingRef.current = false;
    announcedRunRef.current = run;

    const stopped = run.cancelled > 0 || run.completed + run.failed < run.total;
    if (stopped) {
      setAnnouncement(
        t(
          `Conversion stopped. ${run.completed} done, ${run.cancelled} ready to retry${
            run.failed > 0 ? `, ${run.failed} failed` : ''
          }.`,
          `已停止转换。完成 ${run.completed} 张，${run.cancelled} 张待重试${
            run.failed > 0 ? `，失败 ${run.failed} 张` : ''
          }。`,
        ),
      );
      return;
    }
    if (run.completed === 0) {
      setAnnouncement(
        run.failed > 0
          ? t(
              `${run.failed} image${run.failed === 1 ? '' : 's'} failed. See the list for details.`,
              `${run.failed} 张图片处理失败，请查看列表中的说明。`,
            )
          : t('Conversion finished with no results.', '转换结束，没有可用结果。'),
      );
      return;
    }

    const failedPart = run.failed > 0 ? t(`, ${run.failed} failed`, `，失败 ${run.failed} 张`) : '';
    const readyCount = queue.stats.doneCount;
    const hasPreviousResults = readyCount > run.completed;
    const countLabel = `${run.completed} image${run.completed === 1 ? '' : 's'}`;
    setAnnouncement(
      hasPreviousResults
        ? t(
            `Conversion complete. ${countLabel} converted${failedPart}; ${readyCount} images ready to download in total.`,
            `转换完成：本次转换 ${run.completed} 张${failedPart}；共 ${readyCount} 张可下载。`,
          )
        : t(
            `Conversion complete. ${countLabel} ready to download${failedPart}.`,
            `转换完成：${run.completed} 张可下载${failedPart}。`,
          ),
    );

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const compact = !window.matchMedia('(min-width: 1024px)').matches;
      if (!compact) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.requestAnimationFrame(() => {
        const section = resultsRef.current?.querySelector<HTMLElement>('[data-results-section]');
        if (!section) return;
        section.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'auto' : 'smooth' });
        section.focus({ preventScroll: true });
      });
    }
  }, [
    queue.isConverting,
    queue.runProgress.done,
    queue.runProgress.total,
    queue.lastRun,
    queue.stats.doneCount,
  ]);

  const hasJobs = queue.jobs.length > 0;

  return (
    <div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px] lg:gap-6">
        <div className="min-w-0 space-y-3">
          {hasJobs ? (
            <>
              <FileDropzone compact onFiles={queue.addFiles} disabled={queue.isConverting} />
              <QueuePanel
                jobs={queue.jobs}
                stats={queue.stats}
                isConverting={queue.isConverting}
                isZipping={queue.isZipping}
                overallProgress={queue.overallProgress}
                runProgress={queue.runProgress}
                activeJob={queue.activeJob}
                onRemove={queue.removeJob}
                onClear={queue.clearJobs}
                onDownloadSources={() => void queue.downloadSources()}
                onCancel={queue.cancelConversion}
              />
              {/* On mobile, results appear as a block above the settings card, so
                  keep them hidden while converting to avoid pushing the inline
                  progress/Stop controls around; they are revealed and focused
                  when the run finishes. Desktop keeps live results. */}
              <div ref={resultsRef} className={isConverting ? 'hidden lg:block' : undefined}>
                <OutputPanel
                  jobs={queue.jobs}
                  isZipping={queue.isZipping}
                  onDownload={queue.downloadJob}
                  onDownloadAll={() => void queue.downloadAll()}
                />
              </div>
            </>
          ) : (
            <FileDropzone onFiles={queue.addFiles} />
          )}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <SettingsPanel
            settings={queue.settings}
            disabled={queue.isConverting}
            isConverting={queue.isConverting}
            needsConvertCount={queue.needsConvertCount}
            doneCount={queue.stats.doneCount}
            hasJobs={hasJobs}
            runProgress={queue.runProgress}
            overallProgress={queue.overallProgress}
            activeJob={queue.activeJob}
            onConvert={() => void queue.convertAll()}
            onCancel={queue.cancelConversion}
            setFormat={queue.setFormat}
            setMode={queue.setMode}
            setQuality={queue.setQuality}
            setBackground={queue.setBackground}
            setPreserveMetadata={queue.setPreserveMetadata}
          />
        </aside>
      </div>

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
