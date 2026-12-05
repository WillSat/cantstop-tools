import { Outlet, useLocation } from 'react-router-dom';
import { Suspense, useEffect } from 'react';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { RouteErrorBoundary } from './RouteErrorBoundary';
import { t } from '../../lib/i18n';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

function RouteFallback() {
  return (
    <div
      className="container-page flex min-h-[50vh] items-center justify-center"
      role="status"
      aria-live="polite"
    >
      <span className="pulse-dot size-2 rounded-full bg-accent" />
      <span className="sr-only">{t('Loading…', '加载中…')}</span>
    </div>
  );
}

export function SiteLayout() {
  const { pathname } = useLocation();

  return (
    <div className="grain ambient flex min-h-dvh flex-col">
      <ScrollToTop />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[12px] focus:text-paper"
      >
        {t('Skip to main content', '跳到主要内容')}
      </a>
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <RouteErrorBoundary key={pathname}>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </RouteErrorBoundary>
      </main>
      <SiteFooter />
    </div>
  );
}
