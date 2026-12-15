import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../lib/i18n';
import {
  ArrowLeftIcon,
  LogoMark,
  SpinnerIcon,
  DownloadIcon,
  FileTextIcon,
  LockIcon,
  PlusIcon,
  TrashIcon,
  UnlockIcon,
  UploadIcon,
} from '../icons';
import { useToast } from '../ui/Toast';
import { cn } from '../../lib/utils';
import type { MindMapFileSummary } from '../../lib/mindmap';
import type { MindMapStorageError, MindMapStorageInitResult } from '../../lib/mindmapStorage';
import type { ThemePreference } from '../../hooks/useTheme';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { IconButton } from '../ui/IconButton';
import { MoreIcon } from './MindMapIcons';
import { MindMapCover } from './MindMapCover';
import { MindMapThemeToggle } from './MindMapThemeToggle';
import { MindMapErrorBanner, MindMapStorageNotice } from './MindMapStorageUi';

export interface MindMapOverviewActionError {
  error: MindMapStorageError;
  retry?: () => void;
}

interface MindMapOverviewProps {
  files: MindMapFileSummary[];
  initInfo: MindMapStorageInitResult | null;
  openingId: string | null;
  creating: boolean;
  repairing: boolean;
  error: MindMapOverviewActionError | null;
  onCreate: () => void;
  onOpen: (id: string) => void;
  onImport: (file: File) => Promise<void>;
  onRename: (id: string, name: string) => Promise<boolean>;
  onToggleLock: (id: string, locked: boolean) => Promise<MindMapFileSummary | null>;
  onDelete: (id: string) => Promise<boolean>;
  onExportFile: (id: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onRepair: () => Promise<void>;
  onDismissError: () => void;
  onRetryError: () => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

function relativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return '';
  const diff = Math.max(0, Date.now() - time);
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return t('just now', '刚刚');
  if (diff < hour)
    return t(`${Math.floor(diff / minute)}m ago`, `${Math.floor(diff / minute)} 分钟前`);
  if (diff < day) return t(`${Math.floor(diff / hour)}h ago`, `${Math.floor(diff / hour)} 小时前`);
  if (diff < 7 * day) return t(`${Math.floor(diff / day)}d ago`, `${Math.floor(diff / day)} 天前`);
  return new Date(iso).toLocaleDateString();
}

export function MindMapOverview({
  files,
  initInfo,
  openingId,
  creating,
  repairing,
  error,
  onCreate,
  onOpen,
  onImport,
  onRename,
  onToggleLock,
  onDelete,
  onExportFile,
  onExportBackup,
  onRepair,
  onDismissError,
  onRetryError,
  theme,
  onThemeChange,
}: MindMapOverviewProps) {
  const toast = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MindMapFileSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [actionsId, setActionsId] = useState<string | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const closeActions = () => {
    triggerRef.current?.focus({ preventScroll: true });
    setActionsId(null);
  };

  useEffect(() => {
    if (!actionsId) return;
    const panel = panelRef.current;
    if (panel && panel.getBoundingClientRect().top < 0) {
      panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    const dismiss = (event: PointerEvent) => {
      if (!actionsRef.current?.contains(event.target as Node)) setActionsId(null);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [actionsId]);

  const commitRename = async () => {
    if (!renamingId) return;
    if (!renameDraft.trim()) {
      toast.push(t('A file name is required.', '文件名不能为空。'), 'error');
      return;
    }
    const ok = await onRename(renamingId, renameDraft);
    if (ok) setRenamingId(null);
  };

  const toggleFileLock = async (file: MindMapFileSummary) => {
    const saved = await onToggleLock(file.id, !file.locked);
    if (saved && saved.locked) {
      setRenamingId(null);
      setDeleteTarget((current) => (current?.id === saved.id ? null : current));
    }
  };

  const importFile = async (file: File | undefined) => {
    if (!file || importing) return;
    setImporting(true);
    try {
      await onImport(file);
    } finally {
      setImporting(false);
    }
  };

  const exportFile = async (id: string) => {
    if (exportingId) return;
    setExportingId(id);
    try {
      await onExportFile(id);
    } finally {
      setExportingId(null);
    }
  };

  const exportBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      await onExportBackup();
    } finally {
      setBackupBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await onDelete(deleteTarget.id);
      // Close the dialog either way so the error banner (if any) stays visible.
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const fileActions = (
    <div className="flex items-center gap-2 sm:gap-3">
      <Button
        variant="secondary"
        icon={<UploadIcon size={16} />}
        onClick={() => fileInputRef.current?.click()}
        loading={importing}
        aria-label={t('Import JSON', '导入 JSON')}
        title={t('Import JSON', '导入 JSON')}
        className="max-sm:px-3"
      >
        <span className={files.length ? 'max-[360px]:hidden' : undefined}>
          {t('Import', '导入')}
          <span className="hidden sm:inline"> JSON</span>
        </span>
      </Button>
      <Button
        onClick={onCreate}
        loading={creating}
        icon={<PlusIcon size={17} />}
        className="max-sm:px-3"
      >
        {creating ? t('Creating…', '创建中…') : t('New file', '新建文件')}
      </Button>
    </div>
  );

  return (
    <div className="mindmap-root text-ink">
      <div className="min-h-dvh bg-paper pt-[env(safe-area-inset-top)]">
        <header className="border-b border-line">
          <div className="container-page flex h-15 items-center gap-3 sm:h-[68px] sm:gap-4">
            <Link
              to="/"
              aria-label={t('Back to toolbox', '返回工具箱')}
              title={t('Back to toolbox', '返回工具箱')}
              className="inline-flex h-10 min-w-9 items-center justify-center gap-2.5 rounded-full max-sm:border max-sm:border-line max-sm:bg-surface"
            >
              <ArrowLeftIcon size={16} className="sm:hidden" />
              <LogoMark size={28} className="hidden sm:block" />
              <span className="hidden pt-1 font-serif text-[1.75rem] leading-none font-[540] tracking-[-.045em] sm:inline">
                Cantstop
              </span>
            </Link>
            <span
              aria-hidden="true"
              className="hidden text-lg font-light text-line-strong sm:inline"
            >
              /
            </span>
            <h1 className="text-[15px] font-medium">{t('Mind Map', '思维导图')}</h1>
            <div className="ml-auto flex items-center gap-1 sm:gap-3">
              {files.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<DownloadIcon size={16} />}
                  loading={backupBusy}
                  onClick={() => void exportBackup()}
                  title={t('Export all maps as backup JSON', '导出全部导图为 JSON 备份')}
                  className="max-sm:px-2"
                >
                  {t('Back up all', '备份全部')}
                </Button>
              )}
              <MindMapThemeToggle theme={theme} onChange={onThemeChange} />
            </div>
          </div>
        </header>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            void importFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <main className="container-page pt-7 pb-16 sm:pt-12 lg:pt-16">
          {error ? (
            <MindMapErrorBanner
              error={error.error}
              onExportBackup={() => {
                void exportBackup();
              }}
              exportLabel={t('Export all maps', '导出全部导图')}
              onRetry={error.retry ? onRetryError : undefined}
              onDismiss={onDismissError}
              className="mb-3"
            />
          ) : null}
          <MindMapStorageNotice
            init={initInfo}
            onExportBackup={() => {
              void exportBackup();
            }}
            onRetryRepair={() => {
              void onRepair();
            }}
            repairing={repairing}
            className="mb-3"
          />

          {files.length === 0 ? (
            <div className="flex flex-col items-center pt-[8vh] text-center">
              <MindMapCover />
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-balance">
                {t('Create your first mind map', '创建第一张思维导图')}
              </h2>
              <p className="mt-2 mb-7 text-sm text-muted">
                {t(
                  'Changes are saved automatically in this browser.',
                  '文件会自动保存在当前浏览器中。',
                )}
              </p>
              {fileActions}
            </div>
          ) : (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-7">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-[22px] font-[590] leading-tight tracking-[-0.035em] sm:text-[32px]">
                    {t('My files', '我的文件')}
                  </h2>
                  <span className="font-mono text-sm text-muted">{files.length}</span>
                </div>
                {fileActions}
              </div>
              <div
                className={cn(
                  'grid gap-4 sm:grid-cols-2 lg:gap-5',
                  files.length >= 3 && 'lg:grid-cols-3',
                )}
              >
                {files.map((file) => {
                  const renaming = renamingId === file.id;
                  const opening = openingId === file.id;
                  const expanded = actionsId === file.id;
                  return (
                    <article
                      key={file.id}
                      aria-busy={opening || undefined}
                      className="@container relative min-w-0 rounded-[20px] border border-line bg-surface transition-colors hover:border-line-strong"
                    >
                      <button
                        type="button"
                        disabled={openingId !== null || renaming}
                        onClick={() => onOpen(file.id)}
                        aria-label={t(`Open ${file.name}`, `打开 ${file.name}`)}
                        title={file.name}
                        className="absolute inset-0 rounded-[inherit]"
                      />
                      <div className="pointer-events-none overflow-hidden rounded-t-[19px]">
                        <MindMapCover file={file} />
                      </div>
                      <div className="pointer-events-none grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-4 pr-3 pl-4 sm:py-5 sm:pl-5">
                        {renaming ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            onFocus={(event) => event.currentTarget.select()}
                            onBlur={() => void commitRename()}
                            onKeyDown={(event) => {
                              if (event.nativeEvent.isComposing) return;
                              if (event.key === 'Enter') void commitRename();
                              if (event.key === 'Escape') setRenamingId(null);
                            }}
                            maxLength={80}
                            aria-label={t('File name', '文件名')}
                            className="pointer-events-auto relative w-full rounded-md border border-line-strong bg-paper px-1.5 text-base"
                          />
                        ) : (
                          <h3 className="truncate text-base font-semibold tracking-[-0.015em]">
                            {file.name}
                          </h3>
                        )}
                        <p className="col-span-2 flex flex-wrap items-center gap-x-1.5 text-xs text-muted tabular-nums @min-[345px]:col-span-1">
                          <time dateTime={file.updatedAt}>{relativeTime(file.updatedAt)}</time>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t(
                              file.rootCount === 1 ? '1 root' : `${file.rootCount} roots`,
                              `${file.rootCount} 个根节点`,
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {t(
                              file.nodeCount === 1 ? '1 node' : `${file.nodeCount} nodes`,
                              `${file.nodeCount} 个节点`,
                            )}
                          </span>
                        </p>
                        <div className="pointer-events-auto relative col-start-2 row-start-1 -my-1 flex items-center @min-[345px]:row-end-3">
                          <IconButton
                            size="sm"
                            disabled={openingId !== null || renaming}
                            onClick={() => void toggleFileLock(file)}
                            label={
                              file.locked
                                ? t('Unlock file', '解锁文件')
                                : t('Lock file', '锁定文件')
                            }
                            aria-pressed={file.locked}
                            className={file.locked ? 'text-ink' : undefined}
                          >
                            {file.locked ? <LockIcon size={16} /> : <UnlockIcon size={16} />}
                          </IconButton>
                          <div
                            ref={expanded ? actionsRef : undefined}
                            onBlur={(event) => {
                              if (
                                event.relatedTarget &&
                                !event.currentTarget.contains(event.relatedTarget)
                              )
                                setActionsId(null);
                            }}
                            onKeyDown={(event) => {
                              if (expanded && event.key === 'Escape') {
                                closeActions();
                              }
                            }}
                          >
                            <IconButton
                              size="sm"
                              label={t(`More actions for ${file.name}`, `${file.name} 的更多操作`)}
                              ref={expanded ? triggerRef : undefined}
                              aria-expanded={expanded}
                              disabled={openingId !== null || renaming}
                              onClick={() => setActionsId(expanded ? null : file.id)}
                              className="aria-expanded:bg-sunken"
                            >
                              <MoreIcon />
                            </IconButton>
                            {expanded && (
                              <div
                                className="absolute right-0 bottom-full z-10 mb-1 w-44 rounded-2xl border border-line bg-surface p-1.5 text-[13px] shadow-float"
                                ref={panelRef}
                                onClick={closeActions}
                              >
                                <button
                                  type="button"
                                  disabled={file.locked}
                                  onClick={() => {
                                    setRenamingId(file.id);
                                    setRenameDraft(file.name);
                                  }}
                                  className="flex h-10 w-full items-center gap-3 rounded-xl px-3 hover:bg-sunken disabled:opacity-40"
                                >
                                  <FileTextIcon size={15} />
                                  {t('Rename', '重命名')}
                                </button>
                                <button
                                  type="button"
                                  disabled={exportingId !== null}
                                  onClick={() => void exportFile(file.id)}
                                  className="flex h-10 w-full items-center gap-3 rounded-xl px-3 hover:bg-sunken disabled:opacity-40"
                                >
                                  <DownloadIcon size={15} />
                                  {t('Export JSON', '导出 JSON')}
                                </button>
                                <button
                                  type="button"
                                  disabled={file.locked}
                                  onClick={() => setDeleteTarget(file)}
                                  className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-danger hover:bg-danger/10 disabled:opacity-40"
                                >
                                  <TrashIcon size={15} />
                                  {t('Delete', '删除')}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      {opening && (
                        <div
                          role="status"
                          className="absolute inset-0 flex items-center justify-center gap-2 rounded-[inherit] bg-surface/85 text-sm"
                        >
                          <SpinnerIcon size={16} />
                          {t('Opening…', '正在打开…')}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </main>
      </div>
      <Dialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        labelledBy="mindmap-delete-title"
        closeOnEscape={!deleting}
        dismissOnBackdrop={!deleting}
        className="max-w-sm"
      >
        <h2 id="mindmap-delete-title" className="text-lg font-semibold">
          {t('Delete this file?', '删除这个文件？')}
        </h2>
        <p className="mt-3 line-clamp-3 break-all rounded-lg bg-sunken px-3 py-2 text-sm">
          {deleteTarget?.name}
        </p>
        <p className="mt-3 text-sm text-muted">{t('This cannot be undone.', '此操作无法撤销。')}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button disabled={deleting} variant="ghost" onClick={() => setDeleteTarget(null)}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            loading={deleting}
            variant="danger"
            className="bg-danger/10"
            onClick={() => void confirmDelete()}
          >
            {t('Delete file', '删除文件')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
