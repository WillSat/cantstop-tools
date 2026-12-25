import { useRef } from 'react';
import type { EncoderImage } from '../../hooks/useEncoder';
import type { EncoderInputKind } from '../../lib/encoding/operations';
import { cn, formatBytes } from '../../lib/utils';
import { t } from '../../lib/i18n';
import { FileDropzone } from '../common/FileDropzone';
import { IconButton } from '../ui/IconButton';
import { CloseIcon } from '../icons';

interface InputCardProps {
  inputKind: EncoderInputKind;
  text: string;
  image: EncoderImage | null;
  className?: string;
  onKindChange: (kind: EncoderInputKind) => void;
  onTextChange: (text: string) => void;
  onImageChange: (file: File) => void;
  onRemoveImage: () => void;
}

type Copy = readonly [english: string, chinese: string];

const KINDS: Array<{ id: EncoderInputKind; label: Copy }> = [
  { id: 'text', label: ['Text', '文本'] },
  { id: 'image', label: ['Image', '图片'] },
];

export function InputCard({
  inputKind,
  text,
  image,
  className,
  onKindChange,
  onTextChange,
  onImageChange,
  onRemoveImage,
}: InputCardProps) {
  const replaceRef = useRef<HTMLInputElement>(null);

  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-2.5 sm:py-3.5">
        <h2 className="text-sm font-medium text-ink">{t('Input', '输入')}</h2>
        <div
          className="flex gap-0.5 rounded-lg bg-sunken p-0.5"
          role="group"
          aria-label={t('Input type', '输入类型')}
        >
          {KINDS.map((kind) => {
            const active = inputKind === kind.id;
            return (
              <button
                key={kind.id}
                type="button"
                aria-pressed={active}
                onClick={() => onKindChange(kind.id)}
                className={cn(
                  'h-9 rounded-md px-3.5 text-xs transition-colors',
                  active
                    ? 'bg-surface font-medium text-ink shadow-sm'
                    : 'text-muted hover:text-ink',
                )}
              >
                {t(kind.label[0], kind.label[1])}
              </button>
            );
          })}
        </div>
      </div>

      {inputKind === 'text' ? (
        <>
          <textarea
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            aria-label={t('Input text', '输入文本')}
            placeholder={t('Type or paste text', '输入或粘贴文本')}
            spellCheck={false}
            className="min-h-[106px] sm:min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] w-full resize-y border-0 bg-transparent px-5 py-4 font-mono text-base sm:text-sm leading-relaxed text-ink outline-none placeholder:font-sans placeholder:text-faint"
          />
          <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-2 text-xs text-faint">
            <span className="tabular-nums">
              {text.length.toLocaleString()}{' '}
              {t(text.length === 1 ? 'character' : 'characters', '字符')}
            </span>
            {text.length > 0 ? (
              <button
                type="button"
                onClick={() => onTextChange('')}
                className="inline-flex h-9 items-center rounded-full px-2.5 transition-colors hover:bg-sunken hover:text-ink"
              >
                {t('Clear', '清空')}
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <div className="p-4">
          {image ? (
            <div className="flex items-center gap-3">
              <div className="checkerboard flex size-14 shrink-0 items-center justify-center min-w-0 overflow-hidden rounded-xl border border-line">
                {image.previewable ? (
                  <img src={image.url} alt="" className="size-full object-cover" />
                ) : (
                  <span className="font-mono text-[10px] tracking-[0.06em] text-faint">
                    {image.label}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-ink" title={image.file.name}>
                  {image.file.name}
                </p>
                <p className="mt-0.5 font-mono text-[10.5px] text-faint">
                  {image.label} · {formatBytes(image.size)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => replaceRef.current?.click()}
                  className="inline-flex h-9 items-center rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
                >
                  {t('Replace', '更换')}
                </button>
                <IconButton
                  label={t('Remove image', '移除图片')}
                  onClick={onRemoveImage}
                  tone="danger"
                >
                  <CloseIcon size={15} />
                </IconButton>
              </div>
              <input
                ref={replaceRef}
                type="file"
                accept="image/*,.heic,.heif,.hif,.jxl"
                className="sr-only"
                tabIndex={-1}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) onImageChange(file);
                  event.target.value = '';
                }}
              />
            </div>
          ) : (
            <FileDropzone
              compact
              multiple={false}
              accept="image/*,.heic,.heif,.hif,.jxl"
              onFiles={(files) => {
                const file = files[0];
                if (file) onImageChange(file);
              }}
            />
          )}
        </div>
      )}
    </section>
  );
}
