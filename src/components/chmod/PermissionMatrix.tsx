import { Fragment } from 'react';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';
import {
  type ChmodPermissions,
  type PermissionAction,
  type PermissionSubject,
} from '../../lib/chmod';

const SUBJECTS: Array<{
  id: PermissionSubject;
  flag: string;
  labelEn: string;
  labelZh: string;
}> = [
  { id: 'owner', flag: 'u', labelEn: 'Owner', labelZh: '所有者' },
  { id: 'group', flag: 'g', labelEn: 'Group', labelZh: '用户组' },
  { id: 'other', flag: 'o', labelEn: 'Other', labelZh: '其他用户' },
];

const ACTIONS: Array<{
  id: PermissionAction;
  letter: string;
  labelEn: string;
  labelZh: string;
  value: string;
}> = [
  { id: 'read', letter: 'r', labelEn: 'Read', labelZh: '读取', value: '4' },
  { id: 'write', letter: 'w', labelEn: 'Write', labelZh: '写入', value: '2' },
  { id: 'execute', letter: 'x', labelEn: 'Execute', labelZh: '执行', value: '1' },
];

interface PermissionCellProps {
  checked: boolean;
  label: string;
  letter: string;
  onChange: (checked: boolean) => void;
}

function PermissionCell({ checked, label, letter, onChange }: PermissionCellProps) {
  return (
    <label className="relative block cursor-pointer">
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        aria-label={label}
      />
      <span
        aria-hidden="true"
        className={cn(
          'flex h-10 select-none items-center justify-center rounded-[10px] border font-mono text-[12.5px] transition-colors',
          'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
          checked
            ? 'border-accent/50 bg-accent-soft text-ink'
            : 'border-line bg-surface text-faint hover:border-line-strong hover:text-muted',
        )}
      >
        {letter}
      </span>
    </label>
  );
}

interface PermissionMatrixProps {
  permissions: ChmodPermissions;
  onToggle: (subject: PermissionSubject, action: PermissionAction, checked: boolean) => void;
}

export function PermissionMatrix({ permissions, onToggle }: PermissionMatrixProps) {
  return (
    <div>
      <span className="mono-label">{t('Permission matrix', '权限矩阵')}</span>

      <div
        role="group"
        aria-label={t('Permission matrix', '权限矩阵')}
        className="mt-2.5 grid max-w-[380px] grid-cols-[minmax(56px,0.8fr)_repeat(3,minmax(0,1fr))] items-center gap-1.5"
      >
        <span aria-hidden="true" />
        {ACTIONS.map((action) => (
          <span
            key={action.id}
            className="min-w-0 text-center font-mono text-[10px] uppercase leading-tight tracking-[0.05em] text-faint"
          >
            {t(action.labelEn, action.labelZh)}
            <span aria-hidden="true" className="ml-1 text-[10px] text-faint">
              {action.value}
            </span>
          </span>
        ))}

        {SUBJECTS.map((subject) => (
          <Fragment key={subject.id}>
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span aria-hidden="true" className="font-mono text-[10.5px] text-faint">
                {subject.flag}
              </span>
              <span className="truncate text-[12px] text-ink">
                {t(subject.labelEn, subject.labelZh)}
              </span>
            </span>
            {ACTIONS.map((action) => (
              <PermissionCell
                key={action.id}
                checked={permissions[subject.id][action.id]}
                label={t(
                  `${subject.labelEn} ${action.labelEn.toLowerCase()}`,
                  `${subject.labelZh}${action.labelZh}`,
                )}
                letter={action.letter}
                onChange={(checked) => onToggle(subject.id, action.id, checked)}
              />
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
