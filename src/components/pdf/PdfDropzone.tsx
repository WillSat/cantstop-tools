import { useRef, useState, type DragEvent } from 'react';
import { FileTextIcon, LockIcon, UploadIcon } from '../icons';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

interface PdfDropzoneProps {
  onFile: (file: File) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function PdfDropzone({ onFile, disabled = false, compact = false }: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);

  const open = () => {
    if (!disabled) inputRef.current?.click();
  };

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (disabled) return;
    dragDepth.current += 1;
    if (event.dataTransfer.types.includes('Files')) setDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="application/pdf,.pdf"
      className="sr-only"
      tabIndex={-1}
      onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) onFile(file);
        event.target.value = '';
      }}
    />
  );

  if (compact) {
    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label={t('Choose a PDF', '选择 PDF')}
        onClick={open}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'group flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line-strong/80 px-4 py-3 transition-colors duration-200',
          'hover:border-ink/25 hover:bg-surface',
          dragging && 'border-accent bg-accent-soft/50',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        {input}
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors group-hover:text-ink">
          <UploadIcon size={15} />
        </span>
        <div>
          <div className="text-[12.5px] font-medium text-ink">
            {dragging
              ? t('Drop the PDF here', '松开以读取 PDF')
              : t('Choose a PDF', '选择 PDF 文件')}
          </div>
          <div className="mt-0.5 text-[10.5px] text-faint">
            {t('Drag, click, or choose a file', '拖拽或点击选择文件')}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-label={t('Choose a PDF', '选择 PDF')}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-[24px] border border-dashed border-line-strong bg-surface/70 px-6 py-12 text-center transition-colors duration-300 hover:border-ink/25 hover:bg-surface sm:px-10 sm:py-14',
        dragging && 'border-accent bg-accent-soft/40 ring-1 ring-accent/30',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      {input}
      <div className="mx-auto flex max-w-md flex-col items-center">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-line bg-raised text-ink shadow-sm transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-0.5">
          <FileTextIcon size={26} />
        </span>
        <h2 className="mt-5 text-[19px] font-medium tracking-[-0.025em] text-ink sm:text-[21px]">
          {dragging
            ? t('Drop the PDF here', '松开以读取 PDF')
            : t('Drop a PDF here, or click to choose', '拖入 PDF，或点击选择')}
        </h2>
        <p className="mt-2 font-mono text-[9.5px] tracking-[0.12em] text-faint">PDF</p>
        <p className="mt-4 flex items-center gap-1.5 text-[10.5px] text-faint">
          <LockIcon size={12} className="text-accent" />
          {t('Processed locally, never uploaded', '本地处理，不上传')}
        </p>
      </div>
    </div>
  );
}
