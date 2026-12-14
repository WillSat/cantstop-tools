import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { IconButton } from '../ui/IconButton';
import { useToast } from '../ui/Toast';
import { CloseIcon } from '../icons';
import { usePwa } from './PwaProvider';
import { cacheKind, formatBytes } from './pwaState';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

function cacheGroupLabel(name: string): string {
  switch (cacheKind(name)) {
    case 'shell':
      return t('App shell', '应用外壳');
    case 'runtime':
      return t('Tool resources', '工具资源');
    case 'ai-models':
      return t('AI models', 'AI 模型');
    default:
      return name.replace(/^cantstop-/, '');
  }
}

interface ClearStatus {
  tone: 'success' | 'warn' | 'error';
  message: string;
}

function StorageBreakdownRow({
  label,
  value,
  title,
}: {
  label: string;
  value: string;
  title?: string;
}) {
  return (
    <div
      title={title}
      className="mt-1 flex items-center justify-between gap-3 pl-3 text-[10px] text-faint"
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="size-1 shrink-0 rounded-full bg-current opacity-40" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 font-mono tabular-nums">{value}</span>
    </div>
  );
}

export function OfflineMenu() {
  const pwa = usePwa();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearStatus, setClearStatus] = useState<ClearStatus | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const cacheInfo = pwa.cacheInfo;
  const usage = cacheInfo ? cacheInfo.usage || cacheInfo.cacheBytes : 0;
  const otherBytes = cacheInfo ? Math.max(0, usage - cacheInfo.cacheBytes) : 0;
  const hasCaches = Boolean(cacheInfo && cacheInfo.cacheCount > 0);
  const { refreshCacheInfo } = pwa;

  useEffect(() => {
    if (!open) return;
    setConfirming(false);
    setClearStatus(null);
    void refreshCacheInfo();
  }, [open, refreshCacheInfo]);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  const clearCache = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setClearing(true);
    setClearStatus(null);
    try {
      const result = await pwa.clearCaches();
      if (!result.ok) {
        const message = t(
          'Some caches could not be removed. Reload the page and try again.',
          '部分缓存未能清除，请刷新页面后重试。',
        );
        setClearStatus({ tone: 'error', message });
        toast.push(message, 'error');
      } else if (result.rebuilt) {
        const message = t(
          'Offline cache cleared and the app shell was cached again. Open each tool once more to cache it for offline use.',
          '离线缓存已清除，应用外壳已重新缓存。请再次打开需要的工具以缓存它们。',
        );
        setClearStatus({ tone: 'success', message });
        toast.push(t('Offline cache cleared', '离线缓存已清除'), 'success');
      } else {
        const message = pwa.online
          ? t(
              'Offline cache cleared, but the app shell could not be cached again. Reload while online to cache it.',
              '离线缓存已清除，但应用外壳未能重新缓存。请在联网时刷新页面以完成缓存。',
            )
          : t(
              'Offline cache cleared. Reconnect to the network and reload to make the app available offline again.',
              '离线缓存已清除。请重新联网并刷新页面，以恢复离线可用。',
            );
        setClearStatus({ tone: 'warn', message });
        toast.push(message, 'info');
      }
    } catch {
      const message = t(
        'Could not clear the offline cache. Reload the page and try again.',
        '无法清除离线缓存，请刷新页面后重试。',
      );
      setClearStatus({ tone: 'error', message });
      toast.push(message, 'error');
    } finally {
      setClearing(false);
      setConfirming(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex h-9 items-center gap-1.5 rounded-full px-2 transition-colors hover:bg-sunken hover:text-ink"
      >
        <span
          className={cn('size-1.5 rounded-full', pwa.online ? 'bg-success/70' : 'bg-warn')}
          aria-hidden="true"
        />
        {pwa.online ? t('Offline cache', '离线缓存') : t('Offline', '离线')}
      </button>

      <Dialog
        open={open}
        onClose={() => {
          if (!clearing) setOpen(false);
        }}
        labelledBy="offline-title"
        initialFocusRef={closeRef}
        closeOnEscape={!clearing}
        dismissOnBackdrop={!clearing}
        className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="offline-title" className="text-[14px] font-medium text-ink">
              {t('Offline & install', '离线与安装')}
            </h2>
            <p className="mt-1 text-[10.5px] text-faint">
              {pwa.online ? t('Online', '在线') : t('Offline', '离线')}
              {pwa.supported
                ? pwa.offlineReady
                  ? t(' · app cached', ' · 应用已缓存')
                  : t(' · app not cached', ' · 应用未缓存')
                : ''}
            </p>
          </div>
          <IconButton
            ref={closeRef}
            label={t('Close', '关闭')}
            size="sm"
            disabled={clearing}
            onClick={() => setOpen(false)}
          >
            <CloseIcon size={14} />
          </IconButton>
        </div>

        {pwa.supported && !pwa.offlineReady ? (
          <p
            role="status"
            className={cn(
              'mt-3 rounded-xl border px-3.5 py-2.5 text-[10.5px] leading-relaxed',
              pwa.online
                ? 'border-line bg-sunken/30 text-muted'
                : 'border-warn/30 bg-warn/5 text-ink',
            )}
          >
            {pwa.online
              ? t(
                  'The offline app shell is not cached right now. Reload once while online to cache it for offline use.',
                  '离线应用外壳当前未缓存。请在联网时刷新一次页面，以便离线使用。',
                )
              : t(
                  'You are offline and the app shell is not cached. Reconnect and reload to make the app available offline again.',
                  '当前处于离线状态且应用外壳未缓存。请重新联网并刷新页面，以恢复离线可用。',
                )}
          </p>
        ) : null}

        <div className="mt-4 rounded-xl border border-line bg-sunken/30 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="text-muted">{t('Site storage used', '站点存储占用')}</span>
            <span className="font-mono tabular-nums text-ink">
              {cacheInfo ? formatBytes(usage) : '—'}
            </span>
          </div>
          {cacheInfo?.groups.map((group) => (
            <StorageBreakdownRow
              key={group.name}
              label={cacheGroupLabel(group.name)}
              value={formatBytes(group.bytes)}
              title={`${group.name} · ${t(`${group.entries} entries`, `${group.entries} 项`)}`}
            />
          ))}
          {otherBytes > 0 ? (
            <StorageBreakdownRow
              label={t('Other site data', '其他站点数据')}
              value={formatBytes(otherBytes)}
            />
          ) : null}
          {cacheInfo?.quota ? (
            <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] text-faint">
              <span>{t('Browser quota', '浏览器配额')}</span>
              <span className="font-mono tabular-nums">{formatBytes(cacheInfo.quota)}</span>
            </div>
          ) : null}
          <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] text-faint">
            <span>{t('Offline groups', '离线缓存组')}</span>
            <span className="font-mono tabular-nums">{cacheInfo?.cacheCount ?? 0}</span>
          </div>
        </div>

        <div className="mt-4 grid gap-2">
          {pwa.canInstall ? (
            <Button variant="secondary" onClick={() => void pwa.install()}>
              {t('Install app', '安装应用')}
            </Button>
          ) : null}
          {!pwa.canInstall && isIos && !isStandalone ? (
            <p className="text-[10px] leading-relaxed text-faint">
              {t(
                'On iPhone or iPad, use Share → Add to Home Screen.',
                '在 iPhone 或 iPad 上，可通过“分享”→“添加到主屏幕”安装。',
              )}
            </p>
          ) : null}
          <Button
            variant="secondary"
            onClick={() => void pwa.checkForUpdate()}
            loading={pwa.checking}
            disabled={!pwa.supported}
          >
            {t('Check for updates', '检查更新')}
          </Button>
          <Button
            variant="danger"
            onClick={() => void clearCache()}
            loading={clearing}
            disabled={!hasCaches || !pwa.supported}
          >
            {confirming
              ? t('Click again to clear cache', '再次点击确认清除缓存')
              : t('Clear offline cache', '清除离线缓存')}
          </Button>
        </div>

        {clearStatus ? (
          <p
            role={clearStatus.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={cn(
              'mt-3 rounded-xl border px-3.5 py-2.5 text-[10.5px] leading-relaxed text-ink',
              clearStatus.tone === 'success' && 'border-success/25 bg-success/5',
              clearStatus.tone === 'warn' && 'border-warn/30 bg-warn/5',
              clearStatus.tone === 'error' && 'border-danger/30 bg-danger/5',
            )}
          >
            {clearStatus.message}
          </p>
        ) : null}

        <p className="mt-3 text-[10px] leading-relaxed text-faint">
          {t(
            'Clearing removes cached tool resources and AI models. While online, the app shell is cached again automatically; if you are offline, reconnect and reload before relying on offline mode. Your files and settings are not deleted.',
            '清除缓存会移除已缓存的工具资源和 AI 模型。联网时应用外壳会自动重新缓存；若当前离线，请重新联网并刷新页面后再依赖离线模式。不会删除你的文件或设置。',
          )}
        </p>
        {!pwa.supported ? (
          <p className="mt-2 text-[10px] leading-relaxed text-warn">
            {t(
              'Offline caching is available in the production build.',
              '离线缓存仅在生产构建中启用。',
            )}
          </p>
        ) : null}
      </Dialog>
    </>
  );
}
