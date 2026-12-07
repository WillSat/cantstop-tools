import { t } from '../../lib/i18n';
import type { ThemePreference } from '../../hooks/useTheme';
import { MonitorIcon, MoonIcon, SunIcon } from '../icons';

interface MindMapThemeToggleProps {
  theme: ThemePreference;
  onChange: (theme: ThemePreference) => void;
}

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  auto: 'light',
  light: 'dark',
  dark: 'auto',
};

export function MindMapThemeToggle({ theme, onChange }: MindMapThemeToggleProps) {
  const Icon = theme === 'auto' ? MonitorIcon : theme === 'light' ? SunIcon : MoonIcon;
  const label =
    theme === 'auto'
      ? t('Theme: follow browser', '主题：跟随浏览器')
      : theme === 'light'
        ? t('Theme: light', '主题：浅色')
        : t('Theme: dark', '主题：深色');
  const nextLabel =
    NEXT_THEME[theme] === 'auto'
      ? t('follow browser', '跟随浏览器')
      : NEXT_THEME[theme] === 'light'
        ? t('light', '浅色')
        : t('dark', '深色');
  return (
    <button
      type="button"
      onClick={() => onChange(NEXT_THEME[theme])}
      aria-label={`${label} · ${t('Switch to', '切换到')} ${nextLabel}`}
      title={`${label} · ${t('Switch to', '切换到')} ${nextLabel}`}
      className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
    >
      <Icon size={16} />
    </button>
  );
}
