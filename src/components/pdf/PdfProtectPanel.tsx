import { useId, useState } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { FileDropzone } from '../common/FileDropzone';
import { CloseIcon, DownloadIcon, FileTextIcon, LockIcon, SpinnerIcon } from '../icons';
import { encryptPdf, decryptPdf, fileToBytes, inspectPdf, type PdfInfo } from '../../lib/pdf';
import { t } from '../../lib/i18n';
import { baseName, formatBytes, triggerDownload } from '../../lib/utils';

interface ProtectResult {
  bytes: Uint8Array;
  fileName: string;
  action: 'encrypt' | 'decrypt';
}

export function PdfProtectPanel() {
  const [info, setInfo] = useState<PdfInfo | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProtectResult | null>(null);
  const passwordHintId = useId();
  const mismatchId = useId();

  const loadPdf = async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);
    setPassword('');
    setConfirmPassword('');
    const bytes = await fileToBytes(file);
    const inspected = await inspectPdf(bytes, file.name);
    if (!inspected.ok) {
      setError(t(inspected.error.en, inspected.error.zh));
      setBusy(false);
      return;
    }
    setInfo(inspected.value);
    setBusy(false);
  };

  const reset = () => {
    setInfo(null);
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setResult(null);
    setBusy(false);
  };

  const runAction = async () => {
    if (!info || !password) return;
    if (!info.encrypted && confirmPassword !== password) return;
    setBusy(true);
    setError(null);
    setResult(null);

    const outcome = info.encrypted
      ? await decryptPdf(info.bytes, password)
      : await encryptPdf(info.bytes, password);

    if (outcome.ok) {
      const suffix = info.encrypted ? '-unlocked.pdf' : '-protected.pdf';
      const resultFileName = `${baseName(info.fileName)}${suffix}`;
      const inspected = await inspectPdf(outcome.value, resultFileName);
      if (inspected.ok) setInfo(inspected.value);
      setResult({
        bytes: outcome.value,
        fileName: resultFileName,
        action: info.encrypted ? 'decrypt' : 'encrypt',
      });
      setPassword('');
      setConfirmPassword('');
    } else {
      setError(t(outcome.error.en, outcome.error.zh));
    }
    setBusy(false);
  };

  const passwordMissing = !password;
  const mismatch = !info?.encrypted && confirmPassword.length > 0 && confirmPassword !== password;
  const confirmMissing = !info?.encrypted && confirmPassword.length === 0;
  const hintText = passwordMissing
    ? info?.encrypted
      ? t('Enter the current password to remove protection.', '请输入当前密码以移除保护。')
      : t('Enter a password to enable encryption.', '请输入密码以启用加密。')
    : confirmMissing
      ? t('Repeat the password to enable encryption.', '请再次输入密码以启用加密。')
      : null;
  const describedBy =
    passwordMissing || (!info?.encrypted && confirmMissing)
      ? passwordHintId
      : mismatch
        ? mismatchId
        : undefined;

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <h2 className="text-[13px] font-medium text-ink">
          {t('Password protection', 'PDF 加解密')}
        </h2>
      </div>

      {!info ? (
        <div className="p-4 sm:p-5">
          <FileDropzone
            onFiles={(files) => {
              const file = files[0];
              if (file) void loadPdf(file);
            }}
            disabled={busy}
            multiple={false}
            accept="application/pdf,.pdf"
            showPaste={false}
            formats="PDF"
            icon={<FileTextIcon size={26} />}
            title={t('Drop a PDF here, or click to choose', '拖入 PDF，或点击选择')}
            draggingTitle={t('Drop the PDF here', '松开以读取 PDF')}
            chooseLabel={t('Choose a PDF', '选择 PDF')}
          />
          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-[11px] leading-relaxed text-danger"
            >
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-ink">
                <FileTextIcon size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] text-ink" title={info.fileName}>
                  {info.fileName}
                </p>
                <p className="mt-0.5 font-mono text-[9px] text-faint">
                  {info.pageCount} {t('pages', '页')} · {formatBytes(info.fileSize)}
                </p>
              </div>
              <IconButton
                label={t('Choose another PDF', '更换 PDF')}
                size="sm"
                onClick={reset}
                disabled={busy}
              >
                <CloseIcon size={14} />
              </IconButton>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-sunken/25 px-3 py-2.5">
              <LockIcon size={16} className={info.encrypted ? 'text-accent' : 'text-faint'} />
              <div>
                <p className="text-[11px] font-medium text-ink">
                  {info.encrypted
                    ? t('Password protected', '已加密')
                    : t('Not password protected', '未加密')}
                </p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-faint">
                  {info.encrypted
                    ? t('Enter the current password to remove it.', '输入当前密码即可移除保护。')
                    : t('Set a password to encrypt this PDF.', '设置密码即可加密此 PDF。')}
                </p>
              </div>
            </div>

            <p className="mt-3 text-[10px] leading-relaxed text-faint">
              {t(
                'AES-256 encryption is applied locally. Keep the password safe; it cannot be recovered.',
                'AES-256 加密在本地完成。请妥善保存密码，密码无法找回。',
              )}
            </p>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="pdf-protect-password"
              className="block font-mono text-[9px] uppercase tracking-[0.14em] text-faint"
            >
              {t('Password', '密码')}
            </label>
            <input
              id="pdf-protect-password"
              type="password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setResult(null);
                setError(null);
              }}
              autoComplete={info.encrypted ? 'current-password' : 'new-password'}
              placeholder={
                info.encrypted ? t('Current password', '当前密码') : t('New password', '新密码')
              }
              className="mt-1.5 h-10.5 w-full rounded-xl border border-line bg-surface px-3.5 text-[12px] text-ink transition-colors placeholder:text-faint focus:border-accent/60"
            />

            {!info.encrypted ? (
              <>
                <label
                  htmlFor="pdf-protect-confirm"
                  className="mt-2.5 block font-mono text-[9px] uppercase tracking-[0.14em] text-faint"
                >
                  {t('Confirm password', '确认密码')}
                </label>
                <input
                  id="pdf-protect-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => {
                    setConfirmPassword(event.target.value);
                    setResult(null);
                    setError(null);
                  }}
                  autoComplete="new-password"
                  placeholder={t('Repeat the password', '再次输入密码')}
                  aria-describedby={mismatch ? mismatchId : undefined}
                  className="mt-1.5 h-10.5 w-full rounded-xl border border-line bg-surface px-3.5 text-[12px] text-ink transition-colors placeholder:text-faint focus:border-accent/60"
                />
                {mismatch ? (
                  <p id={mismatchId} className="mt-1.5 text-[10px] leading-relaxed text-danger">
                    {t('Passwords do not match.', '两次输入的密码不一致。')}
                  </p>
                ) : null}
              </>
            ) : null}

            <Button
              className="mt-3 w-full"
              size="md"
              icon={<LockIcon size={14} />}
              loading={busy}
              disabled={busy || !password || (!info.encrypted && confirmPassword !== password)}
              aria-describedby={describedBy}
              onClick={() => void runAction()}
            >
              {info.encrypted ? t('Remove password', '移除密码') : t('Encrypt PDF', '加密 PDF')}
            </Button>

            {hintText ? (
              <p id={passwordHintId} className="mt-2 text-[10px] leading-relaxed text-faint">
                {hintText}
              </p>
            ) : null}

            {error ? (
              <p
                role="alert"
                className="mt-2 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-[10.5px] leading-relaxed text-danger"
              >
                {error}
              </p>
            ) : null}

            {result ? (
              <div
                role="status"
                className="mt-3 rounded-xl border border-accent/25 bg-accent-soft/30 px-3 py-3"
              >
                <p className="text-[11px] font-medium text-ink">
                  {result.action === 'encrypt'
                    ? t('Password added.', '密码已添加。')
                    : t('Password removed.', '密码已移除。')}
                </p>
                <p
                  className="mt-0.5 truncate font-mono text-[9px] text-faint"
                  title={result.fileName}
                >
                  {result.fileName}
                </p>
                <Button
                  className="mt-2.5 w-full"
                  size="sm"
                  icon={<DownloadIcon size={13} />}
                  onClick={() =>
                    triggerDownload(
                      new Blob([result.bytes as unknown as BlobPart], { type: 'application/pdf' }),
                      result.fileName,
                    )
                  }
                >
                  {t('Download PDF', '下载 PDF')}
                </Button>
              </div>
            ) : null}

            {busy ? (
              <p role="status" className="mt-2 flex items-center gap-2 text-[10px] text-muted">
                <SpinnerIcon size={12} className="text-accent" />
                {t('Processing locally…', '正在本地处理…')}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
