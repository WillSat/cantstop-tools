import { Link } from 'react-router-dom';
import { useTheme } from '../../hooks/useTheme';
import { useLanguage } from '../../i18n/I18nProvider';
import { t } from '../../lib/i18n';
import { GridIcon, LogoMark, MonitorIcon, MoonIcon, SunIcon } from '../icons';

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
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

  return (
    <div
      role="group"
      aria-label={t('Theme', '明暗主题')}
      className="flex items-center gap-0.5 rounded-full border border-line bg-surface/70 p-0.5"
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
            onClick={() => setTheme(option.id)}
            className={`flex size-9 items-center justify-center rounded-full transition-colors duration-200 ${
              active ? 'bg-sunken text-ink' : 'text-faint hover:bg-sunken/70 hover:text-ink'
            }`}
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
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
          className={`h-9 min-w-9 rounded-full px-2 font-mono text-[9.5px] transition-colors sm:px-2.5 ${
            language === item.id ? 'bg-sunken font-medium text-ink' : 'text-muted hover:text-ink'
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
        <Link
          to="/"
          className="group relative flex shrink-0 items-center gap-2.5 after:absolute after:-inset-2 after:content-['']"
          aria-label={t('Cantstop Tools home', 'Cantstop Tools 首页')}
        >
          <LogoMark
            size={23}
            className="text-ink transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:rotate-[8deg]"
          />
          <span className="hidden items-baseline gap-2 min-[400px]:flex">
            <span className="text-[15px] font-semibold tracking-[-0.025em] text-ink">Cantstop</span>
            <span className="mono-label hidden text-[9.5px] uppercase tracking-[0.2em] sm:inline">
              Tools
            </span>
          </span>
        </Link>

        <div className="flex items-center gap-1 sm:gap-3.5">
          <Link
            to="/#tools"
            aria-label={t('All tools', '全部工具')}
            title={t('All tools', '全部工具')}
            className="inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 text-[11px] text-muted transition-colors hover:bg-sunken hover:text-ink sm:px-3"
          >
            <GridIcon size={15} />
            <span className="hidden sm:inline">{t('Tools', '工具')}</span>
          </Link>
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
