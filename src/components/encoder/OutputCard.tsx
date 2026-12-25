import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import type { EncoderResult } from '../../hooks/useEncoder';
import { IconButton } from '../ui/IconButton';
import { AlertIcon, CopyIcon, DownloadIcon, ImageIcon } from '../icons';

interface OutputCardProps {
  result: EncoderResult | null;
  error: string | null;
  className?: string;
  onCopy: () => void;
  onDownload: () => void;
}

export function OutputCard({ result, error, className, onCopy, onDownload }: OutputCardProps) {
  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex min-h-[56px] items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="shrink-0 text-[13px] font-medium text-ink">{t('Output', '输出')}</h2>
          {result ? (
            <span className="truncate font-mono text-[10.5px] text-faint">{result.detail}</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {result?.kind === 'text' ? (
            <IconButton label={t('Copy result', '复制结果')} onClick={onCopy}>
              <CopyIcon size={15} />
            </IconButton>
          ) : null}
          {result ? (
            <IconButton label={t('Download result', '下载结果')} onClick={onDownload}>
              <DownloadIcon size={15} />
            </IconButton>
          ) : null}
        </div>
      </div>

      <div>
        <p className="sr-only" role="status">
          {result
            ? t('Output updated', '结果已更新')
            : error
              ? t('Operation failed', '操作失败')
              : ''}
        </p>
        {error ? (
          <div
            role="alert"
            className="flex min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] items-start gap-2.5 px-5 py-4 text-[12px] leading-relaxed text-danger"
          >
            <AlertIcon size={14} className="mt-0.5 shrink-0" />
            {error}
          </div>
        ) : result?.kind === 'text' ? (
          <textarea
            readOnly
            value={result.text}
            aria-label={t('Output result', '输出结果')}
            spellCheck={false}
            className="block min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] w-full resize-y border-0 bg-transparent px-5 py-4 font-mono text-[12px] leading-relaxed text-ink outline-none"
          />
        ) : result?.kind === 'image' ? (
          result.previewable && result.url ? (
            <div className="checkerboard flex min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] items-center justify-center p-4">
              <img
                src={result.url}
                alt={t('Decoded image', '解码得到的图片')}
                className="max-h-[320px] max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="flex min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] flex-col items-center justify-center gap-2 px-5 py-8 text-center">
              <ImageIcon size={22} className="text-faint" />
              <p className="text-[12px] text-muted">{result.mimeType}</p>
              <p className="text-[11px] text-faint">
                {t(
                  "This format can't be previewed. Download it instead.",
                  '该格式无法预览，请直接下载。',
                )}
              </p>
            </div>
          )
        ) : (
          <div className="flex min-h-[200px] min-[82.5rem]:min-h-[clamp(22rem,48svh,40rem)] items-center justify-center px-5 py-8">
            <p className="text-[11.5px] text-faint">
              {t('Result will appear here', '结果会显示在这里')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
