import { ArrowUpRightIcon, LogoMark } from '../icons';
import { OfflineMenu } from '../pwa/OfflineMenu';
import { t } from '../../lib/i18n';

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="container-page flex flex-col gap-4 py-7 text-[11.5px] text-faint sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <LogoMark size={16} className="text-ink" />
          <span className="text-muted">© 2026 Cantstop Tools</span>
        </div>
        <nav className="flex items-center gap-4" aria-label={t('Footer navigation', '页脚导航')}>
          <OfflineMenu />
          <a
            href="https://github.com/WillSat/cantstop-tools"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-ink"
          >
            GitHub
            <ArrowUpRightIcon size={10} />
          </a>
        </nav>
      </div>
    </footer>
  );
}
