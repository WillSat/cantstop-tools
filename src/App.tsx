import { Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SiteLayout } from './components/layout/SiteLayout';
import { ToastProvider } from './components/ui/Toast';
import { PwaProvider } from './components/pwa/PwaProvider';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { I18nProvider, useLanguage } from './i18n/I18nProvider';
import { languageFromPath } from './lib/site';
import {
  ABOUT_PAGE_COMPONENT,
  FULLSCREEN_TOOL_ROUTES,
  LAYOUT_TOOL_ROUTES,
  REDIRECT_ROUTES,
} from './routes';

function FullscreenFallback() {
  return <div className="fixed inset-0 bg-paper" />;
}

function AppRoutes() {
  const { language } = useLanguage();
  const location = useLocation();

  return (
    <div data-language={language}>
      <Routes>
        {FULLSCREEN_TOOL_ROUTES.map(({ path, routePath, Component }) => (
          <Route
            key={path}
            path={routePath}
            element={
              <Suspense fallback={<FullscreenFallback />}>
                <Component />
              </Suspense>
            }
          />
        ))}
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          {LAYOUT_TOOL_ROUTES.map(({ path, routePath, Component }) => (
            <Route key={path} path={routePath} element={<Component />} />
          ))}
          {REDIRECT_ROUTES.map(({ from, to }) => (
            <Route
              key={from}
              path={from.slice(1)}
              element={
                from === '/index.html' ? (
                  <Navigate
                    to={{
                      pathname: '/',
                      search: location.search,
                      hash: location.hash,
                    }}
                    replace
                  />
                ) : (
                  <Navigate to={to} replace />
                )
              }
            />
          ))}
          <Route path="about" element={<ABOUT_PAGE_COMPONENT />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </div>
  );
}

export function App() {
  const basename =
    typeof window !== 'undefined' && languageFromPath(window.location.pathname) === 'zh'
      ? '/zh'
      : undefined;

  return (
    <I18nProvider>
      <BrowserRouter basename={basename}>
        <ToastProvider>
          <PwaProvider>
            <AppRoutes />
          </PwaProvider>
        </ToastProvider>
      </BrowserRouter>
    </I18nProvider>
  );
}
