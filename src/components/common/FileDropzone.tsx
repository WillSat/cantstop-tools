import { useRef, useState } from 'react';
import type { DragEvent, ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { FILE_ACCEPT } from '../../lib/formats';
import { ImagePlusIcon, LockIcon, PasteIcon, PlusIcon } from '../icons';
import { t } from '../../lib/i18n';

interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  compact?: boolean;
  disabled?: boolean;
  multiple?: boolean;
  accept?: string;
  hint?: string;
  showPaste?: boolean;
  formats?: string;
  title?: string;
  draggingTitle?: string;
  chooseLabel?: string;
  /** Custom leading glyph; defaults to the image/add icons. */
  icon?: ReactNode;
}

function collectFiles(list: FileList | null): File[] {
  if (!list) return [];
  return Array.from(list);
}

export function FileDropzone({
  onFiles,
  compact = false,
  disabled = false,
  multiple = true,
  accept = FILE_ACCEPT,
  hint,
  showPaste = true,
  formats = 'HEIC / HEIF · AVIF · JXL · PNG · WEBP · JPG',
  title,
  draggingTitle,
  chooseLabel,
  icon,
}: FileDropzoneProps) {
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
      accept={accept}
      multiple={multiple}
      className="sr-only"
      tabIndex={-1}
      onChange={(event) => {
        onFiles(collectFiles(event.target.files));
        event.target.value = '';
      }}
    />
  );

  const compactAriaLabel = chooseLabel ?? t('Add images', '添加图片');
  const compactTitle = title ?? t('Add images', '添加图片');
  const compactDraggingTitle = draggingTitle ?? t('Drop to add images', '松开以添加图片');

  if (compact) {
    return (
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-label={compactAriaLabel}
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
          'group flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line-strong/80 px-4 py-3 transition-colors duration-200',
          'hover:border-ink/25 hover:bg-surface',
          dragging && 'border-accent bg-accent-soft/50',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        {input}
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors group-hover:text-ink">
          {icon ?? <PlusIcon size={15} />}
        </span>
        <div>
          <div className="text-[12.5px] font-medium text-ink">
            {dragging ? compactDraggingTitle : compactTitle}
          </div>
          <div className="mt-0.5 text-[10.5px] text-faint">
            {hint ?? t('Drag, click or paste', '拖拽、点击或粘贴')}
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
      aria-label={chooseLabel ?? t('Choose images', '选择图片')}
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
        'group relative cursor-pointer overflow-hidden rounded-[20px] border border-dashed border-line-strong flex min-h-[clamp(19rem,40svh,32rem)] flex-col items-center justify-center bg-surface px-5 py-9 text-center transition-colors duration-150 sm:px-10 sm:py-12',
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
          {icon ?? <ImagePlusIcon size={26} />}
        </span>
        <span className="text-[14px] font-medium text-ink">
          {draggingTitle ?? t('Drop to add images', '松开以添加图片')}
        </span>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(var(--line-strong)_0.8px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(90deg,black,transparent_35%,transparent_65%,black)]"
      />
      <div className="mx-auto flex max-w-md flex-col items-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent transition-transform duration-150 ease-[var(--ease-out-expo)] group-hover:-translate-y-0.5">
          {icon ?? <ImagePlusIcon size={26} />}
        </span>
        <h2 className="mt-4 text-[18px] font-medium tracking-[-0.025em] text-ink sm:text-[21px]">
          {title ?? t('Drop images here, or click to choose', '拖入图片，或点击选择')}
        </h2>
        {hint ? <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{hint}</p> : null}
        <p className="mt-3 font-mono text-xs tracking-[0.03em] text-muted">{formats}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted">
          {showPaste ? (
            <>
              <span className="flex items-center gap-1.5">
                <PasteIcon size={13} />
                {t('Paste supported', '支持粘贴')}
              </span>
              <span className="hidden h-3 w-px bg-line-strong sm:block" aria-hidden="true" />
            </>
          ) : null}
          <span className="flex items-center gap-1.5">
            <LockIcon size={13} className="text-muted" />
            {t('Processed locally, never uploaded', '本地处理，不上传')}
          </span>
        </div>
      </div>
    </div>
  );
}
