import { Link } from 'react-router-dom';
import { ArrowUpRightIcon, LogoMark } from '../icons';

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="container-page py-12 lg:py-14">
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-xs">
            <div className="flex items-center gap-2.5">
              <LogoMark size={20} className="text-ink" />
              <span className="text-[13.5px] font-semibold tracking-[-0.02em]">Cantstop Tools</span>
            </div>
            <p className="mt-3.5 text-[12.5px] leading-relaxed text-muted">
              一组安静、克制的浏览器图像工具。所有处理都在本地完成，文件不会离开你的设备。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 text-[12.5px] sm:gap-16">
            <div>
              <div className="eyebrow mb-3.5">工具</div>
              <ul className="space-y-2.5">
                <li>
                  <Link
                    to="/image-converter"
                    className="text-ink-soft transition-colors hover:text-ink"
                  >
                    图片格式转换器
                  </Link>
                </li>
                <li className="text-faint">图片压缩 · 即将推出</li>
                <li className="text-faint">尺寸调整 · 即将推出</li>
              </ul>
            </div>
            <div>
              <div className="eyebrow mb-3.5">格式</div>
              <ul className="space-y-2.5 text-muted">
                <li>HEIC / HEIF</li>
                <li>AVIF · JPEG XL</li>
                <li>PNG · WebP · JPG</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-line pt-6 text-[11.5px] text-faint sm:flex-row sm:items-center sm:justify-between">
          <span>© 2026 Cantstop Tools</span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>本地处理</span>
            <span aria-hidden="true">·</span>
            <span>无上传</span>
            <span aria-hidden="true">·</span>
            <span>无跟踪</span>
            <span aria-hidden="true">·</span>
            <span>基于开源编解码器</span>
            <span aria-hidden="true">·</span>
            <a
              href="https://github.com/WillSat/cantstop-tools"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-muted transition-colors hover:text-ink"
            >
              GitHub
              <ArrowUpRightIcon size={10} />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
