import { useEffect, useState } from 'react';
import { t } from '../../lib/i18n';
import { cn, formatBytes } from '../../lib/utils';
import {
  estimateMindMapStorage,
  type MindMapStorageError,
  type MindMapStorageErrorCode,
  type MindMapStorageInitResult,
} from '../../lib/mindmapStorage';

type StorageErrorLike = Pick<MindMapStorageError, 'code' | 'message'> & {
  detail?: string;
};

function errorCopy(code: MindMapStorageErrorCode): { title: string; body: string } {
  switch (code) {
    case 'quota':
      return {
        title: t('Browser storage is full', '浏览器存储空间已满'),
        body: t(
          'Your latest changes were not saved. Export a JSON backup first, then free up browser storage (or delete old maps) and retry.',
          '最新修改未能保存。请先导出 JSON 备份，然后清理浏览器存储（或删除旧导图）后重试。',
        ),
      };
    case 'unavailable':
      return {
        title: t('Browser storage is unavailable', '浏览器存储不可用'),
        body: t(
          'This browser is blocking local storage (private mode or site settings), so changes cannot be saved. Export a JSON backup before leaving this page.',
          '当前浏览器禁止了本地存储（如隐私模式或站点设置），修改无法保存。离开页面前请先导出 JSON 备份。',
        ),
      };
    case 'corrupt':
      return {
        title: t('Stored map data is damaged', '已存储的导图数据损坏'),
        body: t(
          'A saved map could not be read. Export a JSON backup of what still works, then retry or free storage.',
          '无法读取某份已保存的导图。请先导出仍可用内容的 JSON 备份，然后重试或清理存储。',
        ),
      };
    case 'transaction':
      return {
        title: t('Saving was interrupted', '保存被中断'),
        body: t(
          'The browser stopped the storage write. Your map is still open; retry the save or export a JSON backup first.',
          '浏览器中止了存储写入。导图仍处于打开状态；请重试保存，或先导出 JSON 备份。',
        ),
      };
    default:
      return {
        title: t("Changes aren't saved yet", '修改尚未保存'),
        body: t(
          'Something went wrong while saving. Retry the save, or export a JSON backup to keep your work safe.',
          '保存时出现问题。请重试保存，或先导出 JSON 备份以防丢失。',
        ),
      };
  }
}

function AlertIcon({ className }: { className?: string }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3.5 21.5 20H2.5L12 3.5Z" />
      <path d="M12 9.5v5" />
      <circle cx="12" cy="17.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function useStorageUsage(enabled: boolean): string | null {
  const [usage, setUsage] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) {
      setUsage(null);
      return;
    }
    let cancelled = false;
    void estimateMindMapStorage().then((estimate) => {
      if (cancelled) return;
      if (
        typeof estimate.usage === 'number' &&
        typeof estimate.quota === 'number' &&
        estimate.quota > 0 &&
        estimate.usage > 0
      ) {
        setUsage(
          t(
            `${formatBytes(estimate.usage)} of ${formatBytes(estimate.quota)} used`,
            `已使用 ${formatBytes(estimate.usage)} / ${formatBytes(estimate.quota)}`,
          ),
        );
      } else if (typeof estimate.usage === 'number' && estimate.usage > 0) {
        setUsage(t(`${formatBytes(estimate.usage)} used`, `已使用 ${formatBytes(estimate.usage)}`));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return usage;
}

const primaryButton =
  'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-3.5 text-[10.5px] font-semibold text-[rgb(var(--mm-glass-bg))] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--mm-ink-strong))] disabled:opacity-50';
const secondaryButton =
  'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-[rgb(var(--mm-glass-border)/0.18)] bg-[rgb(var(--mm-glass-bg)/0.55)] px-3.5 text-[10.5px] font-semibold text-[rgb(var(--mm-ink)/0.82)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.07)] hover:text-[rgb(var(--mm-ink-strong))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--mm-ink-strong))] disabled:opacity-50';
const ghostButton =
  'inline-flex min-h-9 items-center justify-center rounded-xl px-2.5 text-[10.5px] font-medium text-[rgb(var(--mm-ink)/0.60)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--mm-ink-strong))]';

export interface MindMapErrorBannerProps {
  error: StorageErrorLike;
  variant?: 'overlay' | 'inline';
  onExportBackup: () => void;
  exportLabel?: string;
  onRetry?: () => void;
  retrying?: boolean;
  onDismiss?: () => void;
  onLeave?: () => void;
  leaveLabel?: string;
  className?: string;
}

/**
 * Actionable save/load error banner. Uses role="alert" so assistive tech
 * announces the failure and offers a backup action before retrying.
 */
export function MindMapErrorBanner({
  error,
  variant = 'inline',
  onExportBackup,
  exportLabel,
  onRetry,
  retrying = false,
  onDismiss,
  onLeave,
  leaveLabel,
  className,
}: MindMapErrorBannerProps) {
  const copy = errorCopy(error.code);
  const usage = useStorageUsage(error.code === 'quota' || error.code === 'transaction');
  return (
    <div
      role="alert"
      className={cn(
        'mm-glass pointer-events-auto flex items-start gap-2.5 rounded-2xl border border-danger/30 bg-[rgb(var(--mm-glass-bg)/0.92)] p-3 text-[rgb(var(--mm-ink))] shadow-[var(--mm-glass-shadow)]',
        variant === 'overlay' ? 'mx-2 mt-2 w-[min(calc(100%-1rem),560px)] sm:mx-3' : 'w-full',
        className,
      )}
    >
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
        <AlertIcon />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-semibold text-danger">{copy.title}</p>
        <p className="mt-0.5 text-[10.5px] leading-relaxed text-[rgb(var(--mm-ink)/0.76)]">
          {copy.body}
        </p>
        {usage ? (
          <p className="mt-1 font-mono text-[9px] text-[rgb(var(--mm-ink)/0.48)]">{usage}</p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onExportBackup}
            className={primaryButton}
            title={t('Download a JSON backup of this map', '下载此导图的 JSON 备份')}
          >
            {exportLabel ?? t('Export JSON backup', '导出 JSON 备份')}
          </button>
          {onRetry ? (
            <button type="button" onClick={onRetry} disabled={retrying} className={secondaryButton}>
              {retrying ? t('Retrying…', '重试中…') : t('Retry', '重试')}
            </button>
          ) : null}
          {onLeave ? (
            <button type="button" onClick={onLeave} className={ghostButton}>
              {leaveLabel ?? t('Leave anyway', '仍然离开')}
            </button>
          ) : null}
        </div>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('Dismiss', '关闭提示')}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.45)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
        >
          ×
        </button>
      ) : null}
    </div>
  );
}

export interface MindMapStorageNoticeProps {
  init: MindMapStorageInitResult | null;
  onExportBackup?: () => void;
  exportLabel?: string;
  onRetryRepair?: () => void;
  repairing?: boolean;
  className?: string;
}

/**
 * Non-blocking storage health notice: IndexedDB fallback, skipped legacy data,
 * unreadable records or a failed index repair.
 */
export function MindMapStorageNotice({
  init,
  onExportBackup,
  exportLabel,
  onRetryRepair,
  repairing = false,
  className,
}: MindMapStorageNoticeProps) {
  const fallback = init?.backend === 'localstorage';
  const corruptCount = init?.repaired?.corrupt.length ?? 0;
  const skippedLegacy = init?.migrated?.skippedLegacyKeys ?? 0;
  const repairFailed = init?.repaired?.persisted === false || Boolean(init?.repaired?.warning);
  const journalFailed = Boolean(init?.journalWarning);
  const signature = `${fallback}|${corruptCount}|${skippedLegacy}|${repairFailed}|${journalFailed}`;
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(null);
  useEffect(() => {
    setDismissedSignature(null);
  }, [signature]);
  if (!init || dismissedSignature === signature) return null;
  if (!fallback && corruptCount === 0 && skippedLegacy === 0 && !repairFailed && !journalFailed) {
    return null;
  }

  const lines: string[] = [];
  if (repairFailed) {
    lines.push(
      t(
        'The map index could not be repaired. Your maps are still readable, but saving may fail until browser storage is freed.',
        '导图索引未能修复。导图仍可读取，但在释放浏览器存储前保存可能失败。',
      ),
    );
  }
  if (journalFailed) {
    lines.push(
      t(
        "Unsaved edits from your last visit couldn't be restored automatically. They are still kept locally and included in Export all maps; free up browser storage and reload to try again.",
        '上次离开前的未保存修改未能自动恢复。它们仍保留在本机并已包含在“导出全部导图”中；释放浏览器存储后重新加载即可再次尝试。',
      ),
    );
  }
  if (fallback) {
    lines.push(
      t(
        'IndexedDB is unavailable, so maps are kept in limited browser storage (about 5 MB). Export a JSON backup to keep large or many maps safe.',
        'IndexedDB 不可用，导图仅保存在有限的浏览器存储中（约 5 MB）。请导出 JSON 备份以保护较大或较多的导图。',
      ),
    );
  }
  if (corruptCount > 0) {
    lines.push(
      t(
        `${corruptCount} stored map${corruptCount === 1 ? '' : 's'} could not be read and ${
          corruptCount === 1 ? 'was' : 'were'
        } skipped. The original data was left untouched.`,
        `有 ${corruptCount} 份已保存的导图无法读取，已跳过（原始数据未删除）。`,
      ),
    );
  }
  if (skippedLegacy > 0) {
    lines.push(
      t(
        `${skippedLegacy} old local storage ${skippedLegacy === 1 ? 'entry' : 'entries'} could not be read and ${
          skippedLegacy === 1 ? 'was' : 'were'
        } left untouched.`,
        `有 ${skippedLegacy} 条旧本地存储记录无法读取，已原样保留。`,
      ),
    );
  }

  return (
    <div
      role="status"
      className={cn(
        'mm-glass flex items-start gap-2.5 rounded-2xl border border-warn/30 bg-[rgb(var(--mm-glass-bg)/0.86)] p-3 text-[rgb(var(--mm-ink))]',
        className,
      )}
    >
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-warn/10 text-warn">
        <AlertIcon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="space-y-1 text-[10.5px] leading-relaxed text-[rgb(var(--mm-ink)/0.78)]">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {onExportBackup ? (
            <button type="button" onClick={onExportBackup} className={primaryButton}>
              {exportLabel ?? t('Export all maps', '导出全部导图')}
            </button>
          ) : null}
          {repairFailed && onRetryRepair ? (
            <button
              type="button"
              onClick={onRetryRepair}
              disabled={repairing}
              className={secondaryButton}
            >
              {repairing ? t('Repairing…', '修复中…') : t('Retry repair', '重试修复')}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setDismissedSignature(signature)}
            className={ghostButton}
          >
            {t('Dismiss', '关闭')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Full-screen loading state shown while storage initializes/migrates. */
export function MindMapLoadingState() {
  return (
    <div className="mindmap-root fixed inset-0 flex items-center justify-center overflow-hidden bg-[var(--mm-page-bg)] p-6 font-sans text-[rgb(var(--mm-ink))]">
      <div
        role="status"
        aria-live="polite"
        className="mm-glass flex w-[min(90vw,340px)] flex-col items-center gap-3 rounded-3xl border border-[rgb(var(--mm-glass-border)/var(--mm-glass-border-alpha))] bg-[rgb(var(--mm-glass-bg)/var(--mm-glass-alpha))] px-6 py-8 text-center shadow-[var(--mm-glass-shadow)]"
      >
        <span
          aria-hidden="true"
          className="size-7 animate-spin rounded-full border-2 border-[rgb(var(--mm-ink)/0.16)] border-t-[rgb(var(--mm-ink)/0.72)]"
        />
        <p className="text-[13px] font-semibold">{t('Loading maps…', '正在加载导图…')}</p>
        <p className="text-[10px] leading-relaxed text-[rgb(var(--mm-ink)/0.50)]">
          {t(
            'Reading local storage on this device. Nothing is uploaded.',
            '正在读取本机存储，不会上传任何内容。',
          )}
        </p>
      </div>
    </div>
  );
}

export interface MindMapErrorScreenProps {
  error: StorageErrorLike;
  onRetry: () => void;
  retrying?: boolean;
}

function loadErrorCopy(code: MindMapStorageErrorCode): { title: string; body: string } {
  switch (code) {
    case 'unavailable':
      return {
        title: t('Browser storage is unavailable', '浏览器存储不可用'),
        body: t(
          'Saved maps cannot be read because this browser is blocking local storage (private mode or site settings). Allow site data, or open this page in a normal window, then try again.',
          '当前浏览器禁止了本地存储（如隐私模式或站点设置），无法读取已保存的导图。请允许站点数据，或在普通窗口中打开后重试。',
        ),
      };
    case 'quota':
      return {
        title: t('Browser storage is full', '浏览器存储空间已满'),
        body: t(
          'The map list could not be loaded because browser storage is full. Free some space for this site, then try again.',
          '由于浏览器存储空间已满，无法加载导图列表。请为该站点释放一些空间后重试。',
        ),
      };
    default:
      return {
        title: t("Maps couldn't be loaded", '无法加载导图'),
        body: t(
          'Something went wrong while reading local storage. Your data has not been deleted. Try again, or check browser storage settings.',
          '读取本地存储时出现问题。数据并未被删除。请重试，或检查浏览器存储设置。',
        ),
      };
  }
}

/** Full-screen failure state when the initial map list cannot be loaded. */
export function MindMapErrorScreen({ error, onRetry, retrying = false }: MindMapErrorScreenProps) {
  const copy = loadErrorCopy(error.code);
  return (
    <div className="mindmap-root fixed inset-0 flex items-center justify-center overflow-hidden bg-[var(--mm-page-bg)] p-4 font-sans text-[rgb(var(--mm-ink))]">
      <div
        role="alert"
        className="mm-glass flex w-[min(92vw,440px)] flex-col items-start gap-3 rounded-3xl border border-danger/30 bg-[rgb(var(--mm-glass-bg)/0.92)] p-5 shadow-[var(--mm-glass-shadow)]"
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-danger/10 text-danger">
          <AlertIcon />
        </span>
        <div>
          <h1 className="text-[15px] font-semibold text-danger">{copy.title}</h1>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[rgb(var(--mm-ink)/0.76)]">
            {copy.body}
          </p>
          {error.message ? (
            <p className="mt-2 break-words rounded-lg bg-[rgb(var(--mm-hover)/0.05)] px-2.5 py-1.5 font-mono text-[9px] leading-relaxed text-[rgb(var(--mm-ink)/0.55)]">
              {error.message}
            </p>
          ) : null}
        </div>
        <button type="button" onClick={onRetry} disabled={retrying} className={primaryButton}>
          {retrying ? t('Retrying…', '重试中…') : t('Try again', '重试')}
        </button>
      </div>
    </div>
  );
}

export interface MindMapSaveStatusProps {
  state: 'saved' | 'saving' | 'error';
  className?: string;
}

/** Compact, accurate save indicator for the editor top bar. */
export function MindMapSaveStatus({ state, className }: MindMapSaveStatusProps) {
  const label =
    state === 'error'
      ? t('Not saved', '未保存')
      : state === 'saving'
        ? t('Saving…', '保存中…')
        : t('Saved', '已保存');
  return (
    <span
      role="status"
      aria-live="polite"
      data-save-state={state}
      title={label}
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap px-1 text-[9px] font-medium',
        state === 'error' ? 'text-danger' : 'text-[rgb(var(--mm-ink)/0.48)]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-1.5 rounded-full',
          state === 'error'
            ? 'bg-danger'
            : state === 'saving'
              ? 'animate-pulse bg-warn'
              : 'bg-[rgb(var(--mm-ink)/0.35)]',
        )}
      />
      <span className="hidden sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </span>
  );
}
