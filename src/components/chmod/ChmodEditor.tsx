import { useId } from 'react';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  CHMOD_PRESETS,
  formatOctalMode,
  type ChmodPermissions,
  type PermissionAction,
  type PermissionSubject,
  type SpecialPermission,
} from '../../lib/chmod';
import { PermissionMatrix } from './PermissionMatrix';
import { AlertIcon, CheckIcon, RotateCcwIcon } from '../icons';

const SPECIALS: Array<{
  id: SpecialPermission;
  labelEn: string;
  labelZh: string;
  descriptionEn: string;
  descriptionZh: string;
}> = [
  {
    id: 'setuid',
    labelEn: 'Setuid',
    labelZh: 'Setuid',
    descriptionEn: "Runs with the owner's privileges",
    descriptionZh: '以所有者权限运行',
  },
  {
    id: 'setgid',
    labelEn: 'Setgid',
    labelZh: 'Setgid',
    descriptionEn: "Runs with the group's privileges",
    descriptionZh: '以用户组权限运行',
  },
  {
    id: 'sticky',
    labelEn: 'Sticky',
    labelZh: 'Sticky',
    descriptionEn: 'Only owners can delete files',
    descriptionZh: '仅所有者可删除文件',
  },
];

interface ChmodEditorProps {
  mode: number;
  draft: string;
  invalid: boolean;
  permissions: ChmodPermissions;
  className?: string;
  onDraftChange: (value: string) => void;
  onDraftBlur: () => void;
  onModeChange: (mode: number) => void;
  onTogglePermission: (
    subject: PermissionSubject,
    action: PermissionAction,
    checked: boolean,
  ) => void;
  onToggleSpecial: (special: SpecialPermission, checked: boolean) => void;
  onReset: () => void;
}

export function ChmodEditor({
  mode,
  draft,
  invalid,
  permissions,
  className,
  onDraftChange,
  onDraftBlur,
  onModeChange,
  onTogglePermission,
  onToggleSpecial,
  onReset,
}: ChmodEditorProps) {
  const octalId = useId();
  const helpId = useId();

  return (
    <section
      className={cn(
        'overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-[13px] font-medium text-ink">{t('Permissions', '权限')}</h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink"
        >
          <RotateCcwIcon size={12} />
          {t('Reset', '重置')}
        </button>
      </div>

      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <div>
          <label htmlFor={octalId} className="block">
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-[12px] text-muted">{t('Octal mode', '八进制模式')}</span>
              <span className="font-mono text-[10.5px] text-faint">
                {t('3 or 4 digits · 0–7', '3 或 4 位 · 0–7')}
              </span>
            </span>
            <input
              id={octalId}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onBlur={onDraftBlur}
              onFocus={(event) => event.currentTarget.select()}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalid}
              aria-describedby={helpId}
              placeholder="755"
              className={cn(
                'mt-2 h-12 w-full rounded-xl border bg-surface px-3.5 font-mono text-[16px] tracking-[0.16em] text-ink outline-none transition-colors placeholder:font-sans placeholder:tracking-normal placeholder:text-faint',
                invalid
                  ? 'border-danger/60 focus:border-danger'
                  : 'border-line focus:border-accent/60',
              )}
            />
          </label>
          <div id={helpId} className="mt-2 min-h-[18px]">
            {invalid ? (
              <p
                role="status"
                className="flex items-start gap-1.5 text-[11px] leading-relaxed text-danger"
              >
                <AlertIcon size={12} className="mt-0.5 shrink-0" />
                {t(
                  'Invalid mode. Use 3 or 4 octal digits (0–7).',
                  '无效权限。请输入 3 或 4 位八进制数字（0–7）。',
                )}
              </p>
            ) : (
              <p className="text-[11px] leading-relaxed text-faint">
                {t(
                  'Add a leading digit to set setuid, setgid and sticky.',
                  '增加首位数字可设置 setuid、setgid 与 sticky。',
                )}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <span className="mono-label">{t('Common modes', '常用权限')}</span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CHMOD_PRESETS.map((preset) => {
              const active = preset.mode === mode;
              return (
                <button
                  key={preset.mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onModeChange(preset.mode)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 font-mono text-[11px] transition-colors',
                    active
                      ? 'border-accent/50 bg-accent-soft text-ink'
                      : 'border-line bg-surface text-ink/85 hover:border-line-strong hover:text-ink',
                  )}
                >
                  {formatOctalMode(preset.mode)}
                  <span className="font-sans text-[10.5px] text-faint">
                    {t(preset.labelEn, preset.labelZh)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="my-5 h-px bg-line" />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:gap-6">
          <PermissionMatrix permissions={permissions} onToggle={onTogglePermission} />

          <div className="min-w-0">
            <span className="mono-label">{t('Special bits', '特殊位')}</span>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-3 lg:grid-cols-1">
              {SPECIALS.map((special) => {
                const active = permissions[special.id];
                const label = t(special.labelEn, special.labelZh);
                return (
                  <label
                    key={special.id}
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors',
                      active
                        ? 'border-accent/50 bg-accent-soft/70'
                        : 'border-line bg-surface hover:border-line-strong',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="peer sr-only"
                      checked={active}
                      onChange={(event) => onToggleSpecial(special.id, event.target.checked)}
                      aria-label={`${label} · ${t(special.descriptionEn, special.descriptionZh)}`}
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                        'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
                        active
                          ? 'border-accent bg-accent text-accent-contrast'
                          : 'border-line-strong bg-surface text-transparent',
                      )}
                    >
                      <CheckIcon size={10} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[11px] font-medium leading-snug text-ink">
                        {label}
                      </span>
                      <span className="mt-0.5 block text-[10.5px] leading-relaxed text-faint">
                        {t(special.descriptionEn, special.descriptionZh)}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
              {t(
                'Setuid, setgid and sticky replace the execute letters with s, S, t or T.',
                'Setuid、setgid 与 sticky 会把执行位字母替换为 s、S、t 或 T。',
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
