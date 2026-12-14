import { Link } from 'react-router-dom';
import { LogoMark } from '../icons';
import { OfflineMenu } from '../pwa/OfflineMenu';
import { TipButton } from '../support/TipButton';
import { t } from '../../lib/i18n';

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="container-page flex flex-col gap-4 py-7 text-[11.5px] text-faint sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <LogoMark size={16} className="text-ink" />
          <span className="text-muted">© 2026 Cantstop Tools</span>
        </div>
        <nav
          className="flex flex-wrap items-center gap-x-1 gap-y-1"
          aria-label={t('Footer navigation', '页脚导航')}
        >
          <OfflineMenu />
          <TipButton variant="link" />
          <Link
            to="/about"
            className="inline-flex min-h-9 min-w-9 items-center justify-center px-1 transition-colors hover:text-ink"
          >
            {t('About', '关于')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
