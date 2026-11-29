import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useImageJobs } from '../hooks/useImageJobs';
import { usePageMeta, useWindowPaste } from '../hooks/useSiteMeta';
import { ArrowLeftIcon } from '../components/icons';
import { FileDropzone } from '../components/converter/FileDropzone';
import { MobileActionBar } from '../components/converter/MobileActionBar';
import { QueuePanel } from '../components/converter/QueuePanel';
import { SettingsPanel } from '../components/converter/SettingsPanel';

export function ConverterPage() {
  const queue = useImageJobs();
  usePageMeta(
    '图片格式转换器 · Cantstop Tools',
    '在浏览器中批量转换 HEIC、AVIF、JPEG XL、PNG、WebP 与 JPG，支持有损与无损、透明通道和 ZIP 打包下载。文件不会上传。',
  );

  useWindowPaste(queue.addFiles);

  useEffect(() => {
    const prevent = (event: DragEvent) => {
      event.preventDefault();
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  useEffect(() => {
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
  }, [queue.needsConvertCount, queue.isConverting, queue.convertAll]);

  const hasJobs = queue.jobs.length > 0;

  return (
    <div className="container-page pb-32 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[11px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeftIcon size={12} />
        返回首页
      </Link>

      <h1 className="display mt-4 text-[clamp(2rem,4.6vw,2.9rem)] text-ink">图片格式转换器</h1>

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px] lg:gap-6">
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
                hasStaleResults={queue.jobs.some((job) => job.stale && job.result)}
                onRemove={queue.removeJob}
                onClear={queue.clearJobs}
                onDownload={queue.downloadJob}
                onDownloadAll={() => void queue.downloadAll()}
                onCancel={queue.cancelConversion}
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
          />
        </aside>
      </div>

      <MobileActionBar
        count={queue.jobs.length}
        totalBytes={queue.stats.totalBytes}
        format={queue.format}
        mode={queue.mode}
        quality={queue.quality}
        doneCount={queue.stats.doneCount}
        needsConvertCount={queue.needsConvertCount}
        isConverting={queue.isConverting}
        isZipping={queue.isZipping}
        overallProgress={queue.overallProgress}
        runProgress={queue.runProgress}
        onConvert={() => void queue.convertAll()}
        onDownloadAll={() => void queue.downloadAll()}
        onCancel={queue.cancelConversion}
      />
    </div>
  );
}
