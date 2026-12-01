import { Link } from 'react-router-dom';
import { ArrowUpRightIcon, LogoMark } from '../icons';

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="container-page flex flex-col gap-4 py-7 text-[11.5px] text-faint sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <LogoMark size={16} className="text-ink" />
          <span className="text-muted">© 2026 Cantstop Tools</span>
        </div>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-label="页脚导航">
          <Link to="/image-converter" className="transition-colors hover:text-ink">
            图片转换器
          </Link>
          <Link to="/image-cropper" className="transition-colors hover:text-ink">
            图片裁剪
          </Link>
          <Link to="/spectrogram" className="transition-colors hover:text-ink">
            实时声谱图
          </Link>
          <Link to="/metronome" className="transition-colors hover:text-ink">
            节拍器
          </Link>
          <Link to="/encoder" className="transition-colors hover:text-ink">
            编码与加密
          </Link>
          <Link to="/timestamp" className="transition-colors hover:text-ink">
            时间戳转换
          </Link>
          <Link to="/symbols" className="transition-colors hover:text-ink">
            特殊符号
          </Link>
          <Link to="/regex" className="transition-colors hover:text-ink">
            正则表达式
          </Link>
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
