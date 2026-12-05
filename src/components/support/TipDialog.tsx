import { useEffect, useRef } from 'react';
import { IconButton } from '../ui/IconButton';
import { CloseIcon, HeartIcon } from '../icons';
import { t } from '../../lib/i18n';

interface TipDialogProps {
  open: boolean;
  onClose: () => void;
}

export function TipDialog({ open, onClose }: TipDialogProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-ink/25 p-4 backdrop-blur-sm sm:items-center"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tip-dialog-title"
        className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 text-left shadow-float"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-accent">
              <HeartIcon size={15} />
            </span>
            <h2 id="tip-dialog-title" className="text-[14px] font-medium text-ink">
              {t('Support the author', '赞赏作者')}
            </h2>
          </div>
          <IconButton ref={closeRef} label={t('Close', '关闭')} size="sm" onClick={onClose}>
            <CloseIcon size={14} />
          </IconButton>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          {t(
            'If this site saved you time, you can scan the QR code with Alipay. Thank you.',
            '如果这个网站为你节省了时间，欢迎使用支付宝扫码赞赏，感谢支持。',
          )}
        </p>

        <figure className="mt-4 flex flex-col items-center">
          <span className="rounded-xl border border-line bg-white p-3">
            <img
              src="/alipay-tip.jpg"
              alt={t('Alipay tip QR code', '支付宝赞赏二维码')}
              width={200}
              height={200}
              decoding="async"
              className="size-[200px] object-contain"
            />
          </span>
          <figcaption className="mt-2.5 font-mono text-[10px] tracking-[0.08em] text-ink">
            {t('Alipay · ¥8.88', '支付宝 · ¥8.88')}
          </figcaption>
        </figure>

        <p className="mt-3 text-center text-[9.5px] leading-relaxed text-faint">
          {t(
            'Tips are voluntary. All tools stay free.',
            '赞赏完全自愿，所有工具继续免费使用。',
          )}
        </p>
      </div>
    </div>
  );
}
