import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../lib/i18n';
import {
  ArrowLeftIcon,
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
import { MINDMAP_THEMES, type MindMapFileSummary } from '../../lib/mindmap';
import type { MindMapStorageError, MindMapStorageInitResult } from '../../lib/mindmapStorage';
import type { ThemePreference } from '../../hooks/useTheme';
import { MM_GLASS } from './mindmapStyles';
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

function MapGlyph({ hue }: { hue: number }) {
  return (
    <svg
      width={26}
      height={26}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="7" cy="14" r="4" fill={`hsl(${hue} 46% 46%)`} />
      <circle cx="21" cy="7" r="3" fill={`hsl(${hue} 38% 64%)`} />
      <circle cx="21" cy="21" r="3" fill={`hsl(${hue} 38% 64%)`} />
      <path
        d="M11 14h3c2 0 2-7 4-7M14 14c2 0 2 7 4 7"
        stroke={`hsl(${hue} 35% 52% / 0.65)`}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function rootColor(theme: number): string {
  const hue = MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, theme))]?.hue ?? 201;
  return `hsl(${hue} 46% 44%)`;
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

  useEffect(() => {
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, []);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MindMapFileSummary | null>(null);
  const [importing, setImporting] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteTarget]);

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

  return (
    <div className="mindmap-root fixed inset-0 flex flex-col overflow-hidden bg-[var(--mm-page-bg)] font-sans text-[rgb(var(--mm-ink))]">
      <div
        className="mm-ambient pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -left-40 -top-40 size-[560px] rounded-full bg-[radial-gradient(circle,rgba(64,143,129,0.11),transparent_68%)] blur-3xl" />
        <div className="absolute -bottom-56 right-[-10%] size-[680px] rounded-full bg-[radial-gradient(circle,rgba(187,139,83,0.09),transparent_68%)] blur-3xl" />
      </div>
      <div
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgb(var(--mm-canvas-pattern) / var(--mm-canvas-pattern-alpha)) 1px, transparent 1.2px)',
          backgroundSize: '30px 30px',
          backgroundPosition: '0 0',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex items-start justify-between gap-2 p-3 sm:p-5">
        <div className={cn(MM_GLASS, 'flex items-center gap-2 rounded-2xl p-1.5 pr-3')}>
          <Link
            to="/"
            aria-label={t('Back to toolbox', '返回工具箱')}
            title={t('Back to toolbox', '返回工具箱')}
            className="flex size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <ArrowLeftIcon size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-[13px] font-semibold tracking-[-0.01em]">
                {t('Mind Map', '思维导图')}
              </h1>
            </div>
          </div>
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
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
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            title={t('Import JSON', '导入 JSON')}
            aria-label={t('Import JSON', '导入 JSON')}
            className="flex size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:opacity-35"
          >
            <UploadIcon size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              void exportBackup();
            }}
            disabled={backupBusy || files.length === 0}
            title={t('Export all maps as backup JSON', '导出全部导图为 JSON 备份')}
            aria-label={t('Export all maps as backup JSON', '导出全部导图为 JSON 备份')}
            className="flex size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-35"
          >
            <DownloadIcon size={15} />
          </button>
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
          <MindMapThemeToggle theme={theme} onChange={onThemeChange} />
        </div>
      </div>

      <main className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-4 pb-16 pt-14 sm:px-8 sm:pt-20">
        <div className="mx-auto w-full max-w-[1080px]">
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

          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-[rgb(var(--mm-ink)/0.40)]">
                {String(files.length).padStart(2, '0')} {t('files', '个文件')}
              </p>
              <h2 className="mt-1 text-[clamp(1.8rem,4vw,2.5rem)] font-semibold tracking-[-0.04em]">
                {t('Maps', '我的文件')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onCreate}
              disabled={creating}
              className="flex h-10 items-center gap-2 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-4 text-[11px] font-semibold text-[rgb(var(--mm-glass-bg))] shadow-[0_12px_30px_rgba(24,27,22,0.18)] transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60"
            >
              <PlusIcon size={14} />
              {creating ? t('Creating…', '创建中…') : t('New file', '新建文件')}
            </button>
          </div>

          {files.length === 0 ? (
            <div className={cn(MM_GLASS, 'rounded-3xl px-6 py-14 text-center')}>
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[rgb(var(--mm-hover)/0.05)]">
                <MapGlyph hue={160} />
              </div>
              <p className="mt-4 text-[14px] font-medium">{t('No maps yet.', '还没有文件。')}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={onCreate}
                  disabled={creating}
                  className="flex h-9 items-center gap-1.5 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-3.5 text-[10px] font-semibold text-[rgb(var(--mm-glass-bg))] disabled:pointer-events-none disabled:opacity-60"
                >
                  <PlusIcon size={13} />
                  {creating ? t('Creating…', '创建中…') : t('New file', '新建文件')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-[rgb(var(--mm-glass-border)/0.10)] bg-[rgb(var(--mm-glass-bg)/0.50)] px-3.5 text-[10px] font-medium disabled:pointer-events-none disabled:opacity-60"
                >
                  <UploadIcon size={13} />
                  {t('Import JSON', '导入 JSON')}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {files.map((file) => {
                const renaming = renamingId === file.id;
                const opening = openingId === file.id;
                const roots = file.roots ?? [];
                return (
                  <article
                    key={file.id}
                    aria-busy={opening || undefined}
                    className={cn(
                      MM_GLASS,
                      'group relative flex flex-col overflow-hidden rounded-2xl p-4 transition-colors hover:border-[rgb(var(--mm-glass-border)/0.20)]',
                      file.locked && 'border-[rgb(var(--mm-glass-border)/0.15)]',
                    )}
                  >
                    <button
                      type="button"
                      disabled={openingId !== null || renaming}
                      onClick={() => onOpen(file.id)}
                      aria-label={t(`Open ${file.name}`, `打开 ${file.name}`)}
                      className="absolute inset-0 z-0 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--mm-ink)/0.40)] disabled:cursor-default"
                    />

                    {opening ? (
                      <div
                        role="status"
                        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--mm-glass-bg)/0.72)] text-[10.5px] font-medium text-[rgb(var(--mm-ink)/0.75)] backdrop-blur-sm"
                      >
                        <span
                          aria-hidden="true"
                          className="size-4 animate-spin rounded-full border-2 border-[rgb(var(--mm-ink)/0.16)] border-t-[rgb(var(--mm-ink)/0.72)]"
                        />
                        {t('Opening…', '正在打开…')}
                      </div>
                    ) : null}

                    <div className="pointer-events-none relative z-10 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {renaming ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            onBlur={() => {
                              void commitRename();
                            }}
                            onClick={(event) => event.stopPropagation()}
                            onKeyDown={(event) => {
                              event.stopPropagation();
                              if (event.key === 'Enter') void commitRename();
                              if (event.key === 'Escape') setRenamingId(null);
                            }}
                            maxLength={80}
                            aria-label={t('File name', '文件名')}
                            className="pointer-events-auto w-full rounded-md border border-[rgb(var(--mm-glass-border)/0.15)] bg-[rgb(var(--mm-glass-bg)/0.80)] px-1.5 py-0.5 text-[13px] font-semibold outline-none"
                          />
                        ) : (
                          <h3 className="truncate text-[14px] font-semibold tracking-[-0.015em]">
                            {file.name}
                          </h3>
                        )}
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[9px] text-[rgb(var(--mm-ink)/0.40)]">
                          <span className="whitespace-nowrap">{relativeTime(file.updatedAt)}</span>
                          <span className="text-[rgb(var(--mm-ink)/0.20)]">/</span>
                          <span className="whitespace-nowrap">
                            {file.rootCount} {t('roots', '根')} / {file.nodeCount}{' '}
                            {t('nodes', '节点')}
                          </span>
                        </p>
                      </div>

                      <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-[rgb(var(--mm-glass-border)/0.06)] bg-[rgb(var(--mm-glass-bg)/0.35)] p-0.5">
                        <button
                          type="button"
                          disabled={openingId !== null || renaming}
                          onClick={() => {
                            void toggleFileLock(file);
                          }}
                          title={
                            file.locked ? t('Unlock file', '解锁文件') : t('Lock file', '锁定文件')
                          }
                          aria-label={
                            file.locked ? t('Unlock file', '解锁文件') : t('Lock file', '锁定文件')
                          }
                          aria-pressed={file.locked}
                          className={cn(
                            'flex size-9 items-center justify-center rounded-md transition-colors disabled:pointer-events-none disabled:opacity-40',
                            file.locked
                              ? 'bg-[rgb(var(--mm-hover)/0.08)] text-[rgb(var(--mm-ink-strong))]'
                              : 'text-[rgb(var(--mm-ink)/0.45)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
                          )}
                        >
                          {file.locked ? <LockIcon size={13} /> : <UnlockIcon size={13} />}
                        </button>
                        <button
                          type="button"
                          disabled={file.locked || openingId !== null}
                          onClick={() => {
                            setRenamingId(file.id);
                            setRenameDraft(file.name);
                          }}
                          title={t('Rename', '重命名')}
                          aria-label={t('Rename', '重命名')}
                          className="flex size-9 items-center justify-center rounded-md text-[rgb(var(--mm-ink)/0.45)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-25"
                        >
                          <FileTextIcon size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={exportingId !== null || openingId !== null || renaming}
                          onClick={() => {
                            void exportFile(file.id);
                          }}
                          title={t('Export JSON', '导出 JSON')}
                          aria-label={t('Export JSON', '导出 JSON')}
                          className="flex size-9 items-center justify-center rounded-md text-[rgb(var(--mm-ink)/0.45)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-25"
                        >
                          <DownloadIcon size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={file.locked || openingId !== null || renaming}
                          onClick={() => setDeleteTarget(file)}
                          title={t('Delete', '删除')}
                          aria-label={t('Delete', '删除')}
                          className="flex size-9 items-center justify-center rounded-md text-[rgb(var(--mm-ink)/0.45)] transition-colors hover:bg-danger/10 hover:text-danger disabled:pointer-events-none disabled:opacity-25"
                        >
                          <TrashIcon size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="pointer-events-none relative z-10 mt-3 flex flex-col gap-1.5 overflow-hidden">
                      {roots.length > 0 ? (
                        <>
                          {roots.slice(0, 3).map((root) => (
                            <div
                              key={root.id}
                              className="flex min-w-0 items-center gap-2 rounded-lg border border-[rgb(var(--mm-glass-border)/0.055)] bg-[rgb(var(--mm-glass-bg)/0.40)] px-2.5 py-1.5"
                            >
                              <span
                                className="h-5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: rootColor(root.theme) }}
                              />
                              <span className="truncate text-[11.5px] font-medium text-[rgb(var(--mm-ink)/0.68)]">
                                {root.text || t('Untitled', '未命名')}
                              </span>
                            </div>
                          ))}
                          {roots.length > 3 ? (
                            <span className="pl-1 text-[9px] text-[rgb(var(--mm-ink)/0.32)]">
                              +{roots.length - 3} {t('more roots', '个根节点')}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[11px] text-[rgb(var(--mm-ink)/0.35)]">
                          {t('Empty canvas', '空白画布')}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {deleteTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4 backdrop-blur-md"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setDeleteTarget(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="mindmap-delete-title"
            aria-describedby="mindmap-delete-description"
            className="animate-rise w-[min(92vw,384px)] overflow-hidden rounded-[24px] border border-[rgb(var(--mm-glass-border)/0.35)] bg-[rgb(var(--mm-glass-bg)/0.92)] shadow-[0_32px_90px_rgba(24,27,22,0.22)] backdrop-blur-2xl"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className="p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-danger/10 text-danger">
                  <TrashIcon size={16} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="mindmap-delete-title"
                    className="text-[15px] font-semibold tracking-[-0.015em]"
                  >
                    {t('Delete this file?', '删除这个文件？')}
                  </h2>
                  <p
                    id="mindmap-delete-description"
                    className="mt-1 text-[10.5px] leading-relaxed text-[rgb(var(--mm-ink)/0.48)]"
                  >
                    {t('This cannot be undone.', '此操作无法撤销。')}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-xl border border-[rgb(var(--mm-glass-border)/0.07)] bg-[rgb(var(--mm-hover)/0.025)] px-3 py-2.5">
                <FileTextIcon size={13} className="shrink-0 text-[rgb(var(--mm-ink)/0.35)]" />
                <span className="min-w-0 truncate text-[11px] text-[rgb(var(--mm-ink)/0.65)]">
                  {deleteTarget.name}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[rgb(var(--mm-glass-border)/0.07)] bg-[rgb(var(--mm-hover)/0.02)] px-5 py-3">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-lg px-3 text-[10.5px] font-medium text-[rgb(var(--mm-ink)/0.55)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.05)] hover:text-[rgb(var(--mm-ink-strong))]"
              >
                {t('Cancel', '取消')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  void confirmDelete();
                }}
                className="h-9 rounded-lg bg-danger px-3.5 text-[10.5px] font-semibold text-[rgb(var(--mm-glass-bg))] shadow-[0_4px_14px_rgba(214,52,52,0.25)] transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {deleting ? t('Deleting…', '删除中…') : t('Delete file', '删除文件')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
