import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  IMAGE_OPERATIONS,
  OPERATION_GROUPS,
  OPERATIONS,
  isReversibleOperation,
  type EncoderDirection,
  type EncoderInputKind,
  type EncoderOperation,
} from '../../lib/encoding/operations';
import { AES_FORMAT_NOTE } from '../../lib/encoding/aes';
import { Button } from '../ui/Button';
import { LockIcon } from '../icons';

interface OperationPanelProps {
  inputKind: EncoderInputKind;
  operation: EncoderOperation;
  direction: EncoderDirection;
  password: string;
  isRunning: boolean;
  canRun: boolean;
  runLabel: string;
  runHint: string | null;
  className?: string;
  onOperationChange: (operation: EncoderOperation) => void;
  onDirectionChange: (direction: EncoderDirection) => void;
  onPasswordChange: (password: string) => void;
  onRun: () => void;
}

export function OperationPanel({
  inputKind,
  operation,
  direction,
  password,
  isRunning,
  canRun,
  runLabel,
  runHint,
  className,
  onOperationChange,
  onDirectionChange,
  onPasswordChange,
  onRun,
}: OperationPanelProps) {
  const available = OPERATIONS.filter(
    (item) => inputKind === 'text' || IMAGE_OPERATIONS.includes(item.id),
  );
  const groups = OPERATION_GROUPS.filter((group) =>
    available.some((item) => item.group === group.id),
  );
  const showDirection =
    isReversibleOperation(operation) && !(inputKind === 'image' && operation === 'base64');
  const directionLabels =
    operation === 'aes'
      ? [t('Encrypt', '加密'), t('Decrypt', '解密')]
      : [t('Encode', '编码'), t('Decode', '解码')];
  const legacyHash = operation === 'md5' || operation === 'sha1';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="border-b border-line px-5 py-2.5 sm:py-3.5">
        <h2 className="text-sm font-medium text-ink">{t('Operation', '操作')}</h2>
      </div>

      <div className="space-y-2 sm:space-y-4 px-5 py-2.5 sm:py-4">
        {groups.map((group) => (
          <section key={group.id}>
            <h3 className="mono-label mb-1 sm:mb-2">{t(group.en, group.zh)}</h3>
            <div
              className={cn(
                'grid gap-1.5',
                group.id === '哈希'
                  ? 'grid-cols-2 min-[360px]:grid-cols-4 lg:grid-cols-2'
                  : group.id === '编码' && inputKind === 'text'
                    ? 'grid-cols-3'
                    : 'grid-cols-1',
              )}
            >
              {available
                .filter((item) => item.group === group.id)
                .map((item) => {
                  const active = operation === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      disabled={isRunning}
                      onClick={() => onOperationChange(item.id)}
                      className={cn(
                        'h-9 sm:h-10 rounded-lg border font-mono text-xs tracking-[0.02em] transition-colors',
                        active
                          ? 'border-accent/50 bg-accent-soft text-ink'
                          : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
            </div>
          </section>
        ))}

        {showDirection ? (
          <div
            className="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1"
            role="group"
            aria-label={t('Direction', '方向')}
          >
            {(['encode', 'decode'] as EncoderDirection[]).map((value, index) => {
              const active = direction === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={active}
                  disabled={isRunning}
                  onClick={() => onDirectionChange(value)}
                  className={cn(
                    'h-9 rounded-lg text-xs transition-colors',
                    active
                      ? 'bg-surface font-medium text-ink shadow-sm'
                      : 'text-muted hover:text-ink',
                  )}
                >
                  {directionLabels[index]}
                </button>
              );
            })}
          </div>
        ) : null}

        {operation === 'aes' ? (
          <div>
            <label className="flex flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-[11.5px] text-muted">
                <LockIcon size={12} />
                {t('Password', '密码')}
              </span>
              <input
                type="password"
                value={password}
                disabled={isRunning}
                onChange={(event) => onPasswordChange(event.target.value)}
                placeholder={t('Enter password', '输入密码')}
                autoComplete="off"
                className="h-11 w-full rounded-lg border border-line bg-surface px-2.5 text-base sm:text-sm text-ink outline-none transition-colors focus:border-accent/60"
              />
            </label>
            <p className="mt-2 font-mono text-[10px] leading-relaxed text-faint">
              {t(AES_FORMAT_NOTE.en, AES_FORMAT_NOTE.zh)}
            </p>
          </div>
        ) : null}

        {legacyHash ? (
          <p className="text-xs leading-relaxed text-warn">
            {t(
              'MD5 / SHA-1 are for verification only, not security.',
              'MD5 / SHA-1 仅适合校验，不适合安全用途。',
            )}
          </p>
        ) : null}
      </div>

      <div className="border-t border-line px-5 py-2.5 sm:py-4">
        <Button
          size="lg"
          className="w-full"
          loading={isRunning}
          disabled={!canRun}
          onClick={onRun}
          title={t('Shortcut: ⌘ / Ctrl + Enter', '快捷键：⌘ / Ctrl + Enter')}
          aria-keyshortcuts="Meta+Enter Control+Enter"
          aria-describedby={runHint ? 'encoder-run-help' : undefined}
        >
          {runLabel}
        </Button>
        {runHint ? (
          <p id="encoder-run-help" className="mt-2 text-xs leading-relaxed text-muted">
            {runHint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
