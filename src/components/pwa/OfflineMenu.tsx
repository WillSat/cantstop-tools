import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { useToast } from '../ui/Toast';
import { CloseIcon } from '../icons';
import { usePwa } from './PwaProvider';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function cacheGroupLabel(name: string): string {
  if (name.startsWith('cantstop-shell-')) return t('App shell', '应用外壳');
  if (name === 'cantstop-runtime-v1') return t('Tool resources', '工具资源');
  if (name === 'cantstop-ai-models-v1') return t('AI models', 'AI 模型');
  return name.replace(/^cantstop-/, '');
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
  const closeRef = useRef<HTMLButtonElement>(null);
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
  const cacheInfo = pwa.cacheInfo;
  const usage = cacheInfo ? cacheInfo.usage || cacheInfo.cacheBytes : 0;
  const otherBytes = cacheInfo ? Math.max(0, usage - cacheInfo.cacheBytes) : 0;

  useEffect(() => {
    if (!open) return;
    setConfirming(false);
    void pwa.refreshCacheInfo();
    const timer = window.setTimeout(() => closeRef.current?.focus(), 0);
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, pwa.refreshCacheInfo]);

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
    try {
      await pwa.clearCaches();
      toast.push(t('Offline cache cleared', '离线缓存已清除'), 'success');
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
        className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
      >
        <span
          className={cn('size-1.5 rounded-full', pwa.online ? 'bg-success/70' : 'bg-warn')}
          aria-hidden="true"
        />
        {pwa.online ? t('Offline cache', '离线缓存') : t('Offline', '离线')}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-ink/25 p-4 backdrop-blur-sm sm:items-center"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="offline-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-left shadow-float"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="offline-title" className="text-[14px] font-medium text-ink">
                  {t('Offline & install', '离线与安装')}
                </h2>
                <p className="mt-1 text-[10.5px] text-faint">
                  {pwa.online ? t('Online', '在线') : t('Offline', '离线')}
                  {pwa.controlled ? t(' · app cached', ' · 应用已缓存') : ''}
                </p>
              </div>
              <IconButton ref={closeRef} label={t('Close', '关闭')} size="sm" onClick={() => setOpen(false)}>
                <CloseIcon size={14} />
              </IconButton>
            </div>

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
                  <span className="font-mono tabular-nums">
                    {formatBytes(cacheInfo.quota)}
                  </span>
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
                disabled={!pwa.cacheInfo?.cacheCount || !pwa.supported}
              >
                {confirming
                  ? t('Click again to confirm', '再次点击确认清除')
                  : t('Clear offline cache', '清除离线缓存')}
              </Button>
            </div>

            <p className="mt-3 text-[10px] leading-relaxed text-faint">
              {t(
                'Clearing the cache removes downloaded tools and AI models. They will need a network connection to download again. This does not delete your files or settings.',
                '清除缓存会移除已下载的工具和 AI 模型，之后需要联网重新下载。不会删除你的文件或设置。',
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
          </div>
        </div>
      ) : null}
    </>
  );
}
