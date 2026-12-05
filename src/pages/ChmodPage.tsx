import { useCallback, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { ChmodEditor } from '../components/chmod/ChmodEditor';
import { ChmodResult } from '../components/chmod/ChmodResult';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import {
  INITIAL_MODE,
  formatOctalMode,
  modeToPermissions,
  parseOctalMode,
  setPermissionBit,
  setSpecialBit,
  type PermissionAction,
  type PermissionSubject,
  type SpecialPermission,
} from '../lib/chmod';

export function ChmodPage() {
  const toast = useToast();
  const [mode, setMode] = useState(INITIAL_MODE);
  const [draft, setDraft] = useState(() => formatOctalMode(INITIAL_MODE));

  const invalid = parseOctalMode(draft) === null;
  const permissions = modeToPermissions(mode);

  usePageMeta(
    t('Chmod Calculator · Cantstop Tools', 'Chmod 权限计算 · Cantstop Tools'),
    t(
      'Build Unix file permissions visually and convert between octal, symbolic and checkbox form. Copy a ready-to-run chmod command.',
      '可视化设置 Unix 文件权限，在八进制、符号表示与勾选之间同步转换，并复制可直接执行的 chmod 命令。',
    ),
  );

  const applyMode = useCallback((next: number) => {
    setMode(next);
    setDraft(formatOctalMode(next));
  }, []);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    const parsed = parseOctalMode(value);
    if (parsed !== null) setMode(parsed);
  };

  const handleDraftBlur = () => {
    setDraft(formatOctalMode(mode));
  };

  const handleTogglePermission = (
    subject: PermissionSubject,
    action: PermissionAction,
    checked: boolean,
  ) => {
    applyMode(setPermissionBit(mode, subject, action, checked));
  };

  const handleToggleSpecial = (special: SpecialPermission, checked: boolean) => {
    applyMode(setSpecialBit(mode, special, checked));
  };

  const copy = async (label: string, value: string) => {
    const ok = await copyText(value);
    toast.push(
      ok
        ? t(`Copied: ${label}`, `已复制：${label}`)
        : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Chmod Calculator', 'Chmod 权限计算')} />

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-6">
        <ChmodEditor
          mode={mode}
          draft={draft}
          invalid={invalid}
          permissions={permissions}
          onDraftChange={handleDraftChange}
          onDraftBlur={handleDraftBlur}
          onModeChange={applyMode}
          onTogglePermission={handleTogglePermission}
          onToggleSpecial={handleToggleSpecial}
          onReset={() => applyMode(INITIAL_MODE)}
        />
        <aside className="min-w-0 lg:sticky lg:top-24">
          <ChmodResult mode={mode} onCopy={(label, value) => void copy(label, value)} />
        </aside>
      </div>

      <ToolGuide id="chmod" />
    </div>
  );
}
