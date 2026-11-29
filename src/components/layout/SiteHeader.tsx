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
    <header className="sticky top-0 z-50 border-b border-line/80 bg-paper/80 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link
          to="/"
          className="group flex items-center gap-2.5"
          aria-label="Cantstop Tools 首页"
        >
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

        <nav className="hidden items-center gap-8 text-[13px] text-muted md:flex" aria-label="主导航">
          <a href="/#tools" className="transition-colors hover:text-ink">
            工具
          </a>
          <a href="/#principles" className="transition-colors hover:text-ink">
            原则
          </a>
          <a href="/#formats" className="transition-colors hover:text-ink">
            支持格式
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            to="/image-converter"
            aria-current={pathname === '/image-converter' ? 'page' : undefined}
            className="hidden h-9 items-center rounded-full border border-line-strong px-4 text-[12.5px] font-medium text-ink transition-colors hover:bg-sunken aria-[current=page]:bg-sunken sm:inline-flex"
          >
            图片转换
          </Link>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
