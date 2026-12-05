import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { buttonClasses } from '../ui/Button';
import { t } from '../../lib/i18n';

interface RouteErrorBoundaryProps {
  children: ReactNode;
}

interface RouteErrorBoundaryState {
  failed: boolean;
}

export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): RouteErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[route] failed to load', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    const offline = typeof navigator !== 'undefined' && !navigator.onLine;

    return (
      <div
        role="alert"
        className="container-page flex min-h-[55vh] flex-col items-center justify-center py-16 text-center"
      >
        <span className="eyebrow">{offline ? 'Offline' : 'Load error'}</span>
        <h1 className="display mt-4 max-w-[620px] text-[clamp(1.9rem,5vw,2.9rem)] text-ink">
          {offline
            ? t('This tool is not available offline.', '此工具尚未离线缓存。')
            : t('This tool could not load.', '工具加载失败。')}
        </h1>
        <p className="mt-3 max-w-[440px] text-[12px] leading-relaxed text-muted">
          {offline
            ? t(
                'Reconnect and open it once to cache it for offline use.',
                '请联网后打开一次此工具，之后即可离线使用。',
              )
            : t(
                'Check your connection and try again.',
                '请检查网络连接后重试。',
              )}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={buttonClasses({ size: 'md' })}
          >
            {t('Retry', '重试')}
          </button>
          <Link to="/" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
            {t('Back to home', '返回首页')}
          </Link>
        </div>
      </div>
    );
  }
}
