import { Link, useLocation } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';
import { LogoMark, MoonIcon, SunIcon } from '../icons';

function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
      title={isDark ? '切换到浅色模式' : '切换到深色模式'}
      className="relative flex size-9 items-center justify-center rounded-full border border-line text-muted transition-colors duration-200 hover:border-line-strong hover:bg-sunken hover:text-ink"
    >
      <SunIcon
        size={16}
        className={`absolute transition-all duration-300 ${
          isDark ? 'scale-100 rotate-0 opacity-100' : 'scale-50 -rotate-45 opacity-0'
        }`}
      />
      <MoonIcon
        size={16}
        className={`absolute transition-all duration-300 ${
          isDark ? 'scale-50 rotate-45 opacity-0' : 'scale-100 rotate-0 opacity-100'
        }`}
      />
    </button>
  );
}

export function SiteHeader() {
  const { pathname } = useLocation();

  return (
    <header className="relative border-b border-line/80 bg-paper lg:sticky lg:top-0 lg:z-50 lg:bg-paper/80 lg:backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link to="/" className="group flex items-center gap-2.5" aria-label="Cantstop Tools 首页">
          <LogoMark
            size={23}
            className="text-ink transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:rotate-[8deg]"
          />
          <span className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-[-0.025em] text-ink">Cantstop</span>
            <span className="mono-label hidden text-[9.5px] uppercase tracking-[0.2em] sm:inline">
              Tools
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="flex items-center gap-4 text-[13px] text-muted sm:gap-6" aria-label="主导航">
            <Link
              to="/image-converter"
              aria-current={pathname === '/image-converter' ? 'page' : undefined}
              className="transition-colors hover:text-ink aria-[current=page]:text-ink"
            >
              转换
            </Link>
            <Link
              to="/image-cropper"
              aria-current={pathname === '/image-cropper' ? 'page' : undefined}
              className="transition-colors hover:text-ink aria-[current=page]:text-ink"
            >
              裁剪
            </Link>
            <Link
              to="/encoder"
              aria-current={pathname === '/encoder' ? 'page' : undefined}
              className="transition-colors hover:text-ink aria-[current=page]:text-ink"
            >
              编码
            </Link>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
