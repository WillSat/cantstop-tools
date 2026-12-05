import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { CloseIcon, LockIcon } from '../icons';
import { t } from '../../lib/i18n';

interface PdfPasswordDialogProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  onSubmit: (password: string) => void;
  onClose: () => void;
}

export function PdfPasswordDialog({
  open,
  busy,
  error,
  onSubmit,
  onClose,
}: PdfPasswordDialogProps) {
  const [password, setPassword] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  onCloseRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    setPassword('');
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) onCloseRef.current();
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
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-password-title"
        className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5 text-left shadow-float"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && password) onSubmit(password);
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-accent">
              <LockIcon size={15} />
            </span>
            <h2 id="pdf-password-title" className="text-[14px] font-medium text-ink">
              {t('This PDF is encrypted', '此 PDF 已加密')}
            </h2>
          </div>
          <IconButton
            label={t('Close', '关闭')}
            size="sm"
            disabled={busy}
            onClick={onClose}
          >
            <CloseIcon size={14} />
          </IconButton>
        </div>

        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          {t(
            'Enter the password to open it. The file is decrypted locally.',
            '请输入密码以打开文件，解密在本地完成。',
          )}
        </p>

        <label htmlFor="pdf-password" className="mt-4 block font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
          {t('Password', '密码')}
        </label>
        <input
          ref={inputRef}
          id="pdf-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          className="mt-1.5 h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-[13px] text-ink outline-none transition-colors focus:border-accent/60"
        />

        {error ? (
          <p role="alert" className="mt-2 text-[11px] leading-relaxed text-danger">
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            {t('Cancel', '取消')}
          </Button>
          <Button type="submit" loading={busy} disabled={!password || busy}>
            {t('Unlock', '解锁')}
          </Button>
        </div>
      </form>
    </div>
  );
}
