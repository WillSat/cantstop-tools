import { ToolSearch } from '../home/ToolSearch';
import { Link, useLocation } from 'react-router-dom';
import type { ThemePreference } from '../../hooks/useTheme';
import { useLanguage } from '../../i18n/I18nProvider';
import { t } from '../../lib/i18n';
import { ArrowLeftIcon, LogoMark, MonitorIcon, MoonIcon, SunIcon } from '../icons';

export interface SiteHeaderProps {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
}

function ThemeToggle({ theme, onThemeChange }: SiteHeaderProps) {
  const options = [
    {
      id: 'auto' as const,
      label: ['Auto theme', '自动主题'] as const,
      icon: MonitorIcon,
    },
    {
      id: 'light' as const,
      label: ['Light theme', '浅色主题'] as const,
      icon: SunIcon,
    },
    {
      id: 'dark' as const,
      label: ['Dark theme', '深色主题'] as const,
      icon: MoonIcon,
    },
  ];

  const current = options.find((option) => option.id === theme)!;
  return (
    <>
      <label className="relative grid size-10 place-items-center rounded-full hover:bg-sunken focus-within:outline-2 focus-within:outline-accent sm:hidden">
        <current.icon size={18} />
        <select
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          aria-label={t('Theme', '明暗主题')}
          value={theme}
          onChange={(e) => {
            const selected = options.find((option) => option.id === e.target.value);
            if (selected) onThemeChange(selected.id);
          }}
        >
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {t(option.label[0], option.label[1])}
            </option>
          ))}
        </select>
      </label>
      <div
        role="group"
        aria-label={t('Theme', '明暗主题')}
        className="hidden items-center gap-0.5 rounded-full bg-sunken/60 p-0.5 sm:flex"
      >
        {options.map((option) => {
          const Icon = option.icon;
          const active = theme === option.id;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              aria-label={t(option.label[0], option.label[1])}
              title={t(option.label[0], option.label[1])}
              onClick={() => onThemeChange(option.id)}
              className={`flex size-9 items-center justify-center rounded-full transition-colors duration-200 ${
                active
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-faint hover:bg-sunken/70 hover:text-ink'
              }`}
            >
              <Icon size={14} />
            </button>
          );
        })}
      </div>
    </>
  );
}

function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();

  return (
    <>
      <button
        type="button"
        className="size-10 rounded-full text-xs font-medium hover:bg-sunken sm:hidden"
        onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')}
      >
        {language === 'zh' ? 'EN' : '中文'}
      </button>
      <div
        className="hidden items-center gap-0.5 rounded-full bg-sunken/60 p-0.5 sm:flex"
        role="group"
        aria-label={t('Language', '语言')}
      >
        {(
          [
            { id: 'en', label: 'EN' },
            { id: 'zh', label: '中文' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={language === item.id}
            onClick={() => setLanguage(item.id)}
            className={`h-9 min-w-9 rounded-full px-2 text-xs transition-colors sm:px-2.5 ${
              language === item.id
                ? 'bg-surface font-medium text-ink shadow-sm'
                : 'text-muted hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function SiteHeader({ theme, onThemeChange }: SiteHeaderProps) {
  const { pathname } = useLocation();
  const home = pathname === '/';
  return (
    <header className="relative z-50 border-b border-line bg-paper pt-[env(safe-area-inset-top)] lg:sticky lg:top-0">
      <div className="container-page flex h-14 items-center gap-2 sm:h-[68px] sm:gap-5">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-1.5 sm:gap-2.5"
          aria-label={t('Cantstop Tools home', 'Cantstop Tools 首页')}
        >
          <LogoMark size={28} className="size-6 shrink-0 text-ink sm:size-7" />
          <span className="pt-1 font-serif text-[1.35rem] leading-none font-[540] tracking-[-.045em] sm:text-[1.75rem]">
            Cantstop
          </span>
        </Link>
        {!home && (
          <Link
            to="/"
            className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full border border-line bg-surface px-2 text-xs hover:border-line-strong sm:h-10 sm:gap-2 sm:px-4 sm:text-[13px]"
          >
            <ArrowLeftIcon size={14} />
            <span className="hidden sm:inline">{t('Back to home', '返回首页')}</span>
            <span className="sm:hidden">{t('Home', '首页')}</span>
          </Link>
        )}
        <div className="ml-auto flex items-center sm:gap-3">
          {!home && (
            <div className="hidden lg:block">
              <ToolSearch key={pathname} compact />
            </div>
          )}
          <LanguageSwitch />
          <ThemeToggle theme={theme} onThemeChange={onThemeChange} />
        </div>
      </div>
    </header>
  );
}
