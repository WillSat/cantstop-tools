import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/useSiteMeta';
import { buttonClasses } from '../components/ui/Button';
import { ArrowRightIcon } from '../components/icons';

export function NotFoundPage() {
  usePageMeta('页面不存在 · Cantstop Tools');

  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <span className="eyebrow">Error / 404</span>
      <h1 className="display mt-5 text-[clamp(2.4rem,6vw,3.6rem)] text-ink">这里什么都没有。</h1>
      <p className="mt-4 max-w-[360px] text-[13px] leading-relaxed text-muted">
        页面可能已经被移动，或者从未存在过。回到首页，或者直接开始转换图片。
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link to="/" className={buttonClasses({ size: 'md' })}>
          返回首页
        </Link>
        <Link to="/image-converter" className={buttonClasses({ variant: 'secondary', size: 'md' })}>
          打开转换器
          <ArrowRightIcon size={15} />
        </Link>
      </div>
    </div>
  );
}
