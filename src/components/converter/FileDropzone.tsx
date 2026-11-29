import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { cn } from '../../lib/utils';
import { FILE_ACCEPT } from '../../lib/formats';
import { ImagePlusIcon, PasteIcon, PlusIcon } from '../icons';

interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  compact?: boolean;
  disabled?: boolean;
}

function collectFiles(list: FileList | null): File[] {
  if (!list) return [];
  return Array.from(list);
}

export function FileDropzone({ onFiles, compact = false, disabled = false }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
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
    onFiles(collectFiles(event.dataTransfer.files));
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={FILE_ACCEPT}
      multiple
      className="sr-only"
      tabIndex={-1}
      onChange={(event) => {
        onFiles(collectFiles(event.target.files));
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
        onClick={openPicker}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openPicker();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'group flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-dashed border-line-strong/80 px-4 py-3 transition-colors duration-200',
          'hover:border-ink/25 hover:bg-surface',
          dragging && 'border-accent bg-accent-soft/50',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        {input}
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors group-hover:text-ink">
            <PlusIcon size={15} />
          </span>
          <div className="min-w-0">
            <div className="text-[12.5px] font-medium text-ink">
              {dragging ? '松开以添加图片' : '继续添加图片'}
            </div>
            <div className="mt-0.5 truncate text-[10.5px] text-faint">
              拖拽、点击选择，或粘贴剪贴板中的图片
            </div>
          </div>
        </div>
        <span className="mono-label hidden shrink-0 sm:block">HEIC · AVIF · JXL · PNG · WEBP · JPG</span>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      onClick={openPicker}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openPicker();
        }
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-[26px] border border-dashed border-line-strong bg-surface/70 px-6 py-12 text-center shadow-panel transition-colors duration-300 sm:px-10 sm:py-16',
        'hover:border-ink/25 hover:bg-surface',
        dragging && 'border-accent bg-accent-soft/40 ring-1 ring-accent/30',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      {input}
      <div
        className={cn(
          'pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surface/95 opacity-0 backdrop-blur-sm transition-opacity duration-200',
          dragging && 'opacity-100',
        )}
        aria-hidden="true"
      >
        <span className="flex size-14 items-center justify-center rounded-2xl border border-accent/30 bg-accent-soft text-accent">
          <ImagePlusIcon size={26} />
        </span>
        <span className="text-[14px] font-medium text-ink">松开鼠标，开始添加</span>
        <span className="text-[11.5px] text-faint">支持一次拖入多张图片</span>
      </div>

      <div className="mx-auto flex max-w-md flex-col items-center">
        <span className="flex size-14 items-center justify-center rounded-2xl border border-line bg-raised text-ink shadow-sm transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-0.5">
          <ImagePlusIcon size={26} />
        </span>
        <h2 className="mt-6 text-[19px] font-medium tracking-[-0.025em] text-ink sm:text-[21px]">
          拖入图片，或点击选择
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          支持批量选择，最多可一次处理几十张图片
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
          {['HEIC', 'HEIF', 'AVIF', 'JXL', 'PNG', 'WebP', 'JPG'].map((label) => (
            <span
              key={label}
              className="rounded-full border border-line bg-raised px-2.5 py-1 font-mono text-[10px] tracking-[0.04em] text-muted"
            >
              {label}
            </span>
          ))}
        </div>

        <div className="mt-7 flex items-center gap-2 rounded-full border border-line bg-raised px-3.5 py-1.5 text-[10.5px] text-faint">
          <PasteIcon size={13} className="shrink-0" />
          <span className="hidden sm:inline">也可以直接粘贴剪贴板中的图片</span>
          <span className="sm:hidden">支持直接粘贴图片</span>
          <kbd
            className="rounded border border-line bg-sunken px-1.5 py-0.5 font-mono text-[9.5px] text-muted"
            title="macOS 使用 ⌘V，Windows / Linux 使用 Ctrl+V"
          >
            ⌘V
          </kbd>
        </div>

        <p className="mt-6 flex items-center gap-1.5 text-[10.5px] text-faint">
          <span className="size-1 rounded-full bg-success" aria-hidden="true" />
          文件只在你的浏览器中处理，不会上传
        </p>
      </div>
    </div>
  );
}
