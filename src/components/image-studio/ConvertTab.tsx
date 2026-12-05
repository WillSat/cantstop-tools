import { useEffect, useRef } from 'react';
import { useImageJobs } from '../../hooks/useImageJobs';
import { useWindowPaste } from '../../hooks/useSiteMeta';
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
  const lastHandoff = useRef<number | null>(null);

  useWindowPaste(queue.addFiles, active);

  useEffect(() => {
    if (!handoff || lastHandoff.current === handoff.id) return;
    lastHandoff.current = handoff.id;
    queue.addFiles(handoff.files, { allowDuplicates: true });
  }, [handoff, queue.addFiles]);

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
        if (queue.needsConvertCount > 0 && !queue.isConverting) {
          event.preventDefault();
          void queue.convertAll();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, queue.needsConvertCount, queue.isConverting, queue.convertAll]);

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
              <OutputPanel
                jobs={queue.jobs}
                isZipping={queue.isZipping}
                onDownload={queue.downloadJob}
                onDownloadAll={() => void queue.downloadAll()}
              />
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
            onConvert={() => void queue.convertAll()}
            setFormat={queue.setFormat}
            setMode={queue.setMode}
            setQuality={queue.setQuality}
            setBackground={queue.setBackground}
            setPreserveMetadata={queue.setPreserveMetadata}
          />
        </aside>
      </div>
    </div>
  );
}
