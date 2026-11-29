import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useImageJobs } from '../hooks/useImageJobs';
import { usePageMeta, useWindowPaste } from '../hooks/useSiteMeta';
import { FileDropzone } from '../components/converter/FileDropzone';
import { MobileActionBar } from '../components/converter/MobileActionBar';
import { QueuePanel } from '../components/converter/QueuePanel';
import { SettingsPanel } from '../components/converter/SettingsPanel';
import { ImageIcon, LayersIcon, LockIcon, SlidersIcon, ArrowRightIcon } from '../components/icons';

function InfoStrip({ compact = false }: { compact?: boolean }) {
  const items = [
    {
      icon: LockIcon,
      title: '不上传文件',
      description: '解码与编码全部在本机完成',
    },
    {
      icon: ImageIcon,
      title: '六种格式',
      description: 'HEIC / AVIF / JXL / PNG / WebP / JPG',
    },
    {
      icon: SlidersIcon,
      title: '有损 / 无损',
      description: '每种格式的模式都单独标注',
    },
  ];

  return (
    <div className={compact ? 'grid gap-3 sm:grid-cols-3' : 'mt-4 grid gap-3 sm:grid-cols-3'}>
      {items.map(({ icon: Icon, title, description }) => (
        <div
          key={title}
          className="flex items-start gap-3 rounded-2xl border border-line bg-surface/60 px-4 py-3.5"
        >
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-line bg-raised text-muted">
            <Icon size={14} />
          </span>
          <div className="min-w-0">
            <div className="text-[11.5px] font-medium text-ink">{title}</div>
            <div className="mt-0.5 text-[10.5px] leading-relaxed text-faint">{description}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptySteps() {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface/50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
        <span className="text-ink">01 选择图片</span>
        <ArrowRightIcon size={11} />
        <span>02 设定格式</span>
        <ArrowRightIcon size={11} />
        <span>03 批量导出</span>
      </div>
      <span className="text-[10.5px] text-faint">支持拖拽、点击选择与粘贴</span>
    </div>
  );
}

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
  const settingsDisabled = queue.isConverting;

  return (
    <div className="container-page pb-32 pt-7 sm:pt-9 lg:pb-20 lg:pt-12">
      <nav aria-label="面包屑" className="flex items-center gap-2 text-[11px] text-faint">
        <Link to="/" className="transition-colors hover:text-ink">
          首页
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-muted">图片格式转换器</span>
      </nav>

      <div className="mt-6 flex flex-col gap-6 lg:mt-8 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <span className="eyebrow">Tool 01 / Image converter</span>
            <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
          </div>
          <h1 className="display mt-4 text-[clamp(2rem,4.6vw,2.9rem)] text-ink">图片格式转换器</h1>
          <p className="mt-3 max-w-[560px] text-[13px] leading-[1.8] text-muted">
            读取 HEIC、AVIF、JPEG XL、PNG、WebP 与 JPG，导出为 JPG、PNG、WebP、AVIF 或 JXL。
            批量处理、有损或无损、透明通道，全部在浏览器里完成。
          </p>
        </div>

        <ul className="flex flex-wrap gap-1.5 text-[10px] text-muted">
          {[
            { icon: LockIcon, label: '本地处理' },
            { icon: LayersIcon, label: '批量' },
            { icon: SlidersIcon, label: '有损 / 无损' },
          ].map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex items-center gap-1.5 rounded-full border border-line bg-surface/70 px-2.5 py-1"
            >
              <Icon size={11} className="text-accent" />
              {label}
            </li>
          ))}        </ul>
      </div>

      <div className="mt-8 grid items-start gap-4 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_356px] lg:gap-6">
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
              <InfoStrip compact />
            </>
          ) : (
            <>
              <FileDropzone onFiles={queue.addFiles} />
              <EmptySteps />
              <InfoStrip />
            </>
          )}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <SettingsPanel
            settings={queue.settings}
            disabled={settingsDisabled}
            isConverting={queue.isConverting}
            needsConvertCount={queue.needsConvertCount}
            doneCount={queue.stats.doneCount}
            hasJobs={hasJobs}
            runProgress={queue.runProgress}
            isZipping={queue.isZipping}
            onConvert={() => void queue.convertAll()}
            onDownloadAll={() => void queue.downloadAll()}
            setFormat={queue.setFormat}
            setMode={queue.setMode}
            setQuality={queue.setQuality}
            setBackground={queue.setBackground}
          />
          <p className="mt-3 px-1 text-[10px] leading-relaxed text-faint">
            转换结果可以逐张下载，也可以打包为 ZIP。所有解码与编码都在本地完成，速度取决于你的设备。
          </p>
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
