import { type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { usePageMeta } from '../../hooks/useSiteMeta';
import { getRouteMeta, getToolByPath } from '../../lib/tools';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { copyText } from '../../lib/clipboard';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { CopyIcon } from '../icons';
import { Guide } from './Guide';

export const panel = 'min-w-0 rounded-[24px] border border-line bg-surface p-4 shadow-panel sm:p-6';
export const field =
  'block min-w-0 w-full rounded-xl border border-line-strong bg-paper px-3 py-2.5 text-base text-ink sm:text-sm focus:border-accent';
export const label = 'grid min-w-0 content-start gap-1.5 text-sm font-medium';

export function ToolPage({
  children,
  guide,
  compact = false,
}: {
  children: ReactNode;
  guide: string;
  compact?: boolean;
}) {
  const { pathname } = useLocation();
  const tool = getToolByPath(pathname.toLowerCase())!;
  const meta = getRouteMeta(tool.to)!;
  usePageMeta(t(...meta.title), t(...meta.description));
  return (
    <div className={cn('container-page tool-page', compact && 'container-compact')}>
      <h1 className="tool-title">{t(...tool.title)}</h1>
      {children}
      <Guide title={t('How to use', '使用说明')}>
        <p className="text-sm leading-relaxed text-muted">{guide}</p>
      </Guide>
    </div>
  );
}

export function Choices<T extends string>({
  name,
  value,
  items,
  onChange,
}: {
  name: string;
  value: T;
  items: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={name}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-2xl bg-sunken/70 p-1"
    >
      {items.map(([key, title]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className="min-h-9 rounded-xl px-2 sm:px-3 text-sm text-muted transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm"
        >
          {title}
        </button>
      ))}
    </div>
  );
}

export function CopyResult({ text, caption }: { text: string; caption?: string }) {
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={<CopyIcon size={14} />}
      disabled={!text}
      onClick={async () => {
        const ok = await copyText(text);
        toast.push(
          ok
            ? t('Copied', '已复制')
            : t('Copy failed. Select the text to copy it.', '复制失败，请手动选择文本复制。'),
          ok ? 'success' : 'error',
        );
      }}
    >
      {caption ?? t('Copy', '复制')}
    </Button>
  );
}
