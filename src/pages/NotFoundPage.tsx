import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/useSiteMeta';
import { buttonClasses } from '../components/ui/Button';
import { ArrowRightIcon } from '../components/icons';
import { t } from '../lib/i18n';

export function NotFoundPage() {
  usePageMeta(t('Page not found · Cantstop Tools', '页面不存在 · Cantstop Tools'), undefined, { noIndex: true });

  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="eyebrow">404</span>
      <h1 className="display mt-5 text-[clamp(2.4rem,6vw,3.6rem)] text-ink">{t('Page not found.', '页面不存在。')}</h1>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className={buttonClasses({ size: 'md' })}>
          {t('Back to home', '返回首页')}
        </Link>
        <Link to="/image-converter" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
          {t('Open converter', '打开转换器')}
          <ArrowRightIcon size={15} />
        </Link>
      </div>
    </div>
  );
}
