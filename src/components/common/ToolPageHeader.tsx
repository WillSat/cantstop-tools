import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from '../icons';

export function ToolPageHeader({ title }: { title: string }) {
  return (
    <>
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-[11px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeftIcon size={12} />
        返回首页
      </Link>
      <h1 className="display mt-4 text-[clamp(2rem,4.6vw,2.9rem)] text-ink">{title}</h1>
    </>
  );
}
