import { Link } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';
import { useLanguage } from '../../i18n/I18nProvider';
import { t } from '../../lib/i18n';
import { LogoMark, MoonIcon, SunIcon } from '../icons';

function ThemeToggle() {
  const [theme, toggle] = useTheme();
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? t('Switch to light mode', '切换到浅色模式') : t('Switch to dark mode', '切换到深色模式')}
      title={isDark ? t('Switch to light mode', '切换到浅色模式') : t('Switch to dark mode', '切换到深色模式')}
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

function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      className="flex items-center gap-0.5 rounded-full border border-line bg-surface/70 p-0.5"
      role="group"
      aria-label={t('Language', '语言')}
    >
      {([
        { id: 'en', label: 'EN' },
        { id: 'zh', label: '中文' },
      ] as const).map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={language === item.id}
          onClick={() => setLanguage(item.id)}
          className={`h-7 rounded-full px-2.5 font-mono text-[9.5px] transition-colors ${
            language === item.id
              ? 'bg-sunken font-medium text-ink'
              : 'text-muted hover:text-ink'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="relative border-b border-line/80 bg-paper lg:sticky lg:top-0 lg:z-50 lg:bg-paper/80 lg:backdrop-blur-xl">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link to="/" className="group flex items-center gap-2.5" aria-label={t('Cantstop Tools home', 'Cantstop Tools 首页')}>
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

        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
