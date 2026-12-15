import type { CSSProperties } from 'react';
import type { MindMapFileSummary } from '../../lib/mindmap';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { themeHue } from './mindmapEditorChrome';

// Decorative branches frame the saved root labels. Listing files never loads
// the underlying node trees or runs the editor's layout engine.
function Branches({ compact, left }: { compact: boolean; left: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={compact ? '0 -20 96 40' : '0 -60 120 120'}
      className={cn('min-w-0 flex-1', compact ? 'max-w-24' : 'max-w-30', left && 'rotate-180')}
      fill="currentColor"
    >
      {compact ? (
        <>
          <path
            d="M0 0C26 0 22 -11 40 -11M0 0C26 0 22 11 40 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            opacity=".5"
          />
          <rect x="40" y="-15" width={left ? 32 : 46} height="8" rx="4" opacity=".38" />
          <rect x="40" y="7" width={left ? 48 : 26} height="8" rx="4" opacity=".22" />
        </>
      ) : (
        <>
          <path
            d="M0 0C26 0 20 -38 44 -38M0 0H44M0 0C26 0 20 38 44 38M76 -38C92 -38 86 -49 100 -49M76 -38C92 -38 86 -27 100 -27"
            stroke="currentColor"
            fill="none"
            strokeWidth="1.5"
            opacity=".55"
          />
          <rect x="42" y="-44" width="36" height="12" rx="6" opacity=".44" />
          <rect x="42" y="-6" width={left ? 42 : 52} height="12" rx="6" opacity=".28" />
          <rect x="42" y="32" width={left ? 60 : 44} height="12" rx="6" opacity=".38" />
          <circle cx="101" cy="-49" r="4" opacity=".48" />
          <circle cx="101" cy="-27" r="4" opacity=".3" />
        </>
      )}
    </svg>
  );
}

export function MindMapCover({ file }: { file?: MindMapFileSummary }) {
  const roots = file?.roots?.slice(0, 3) ?? [];
  const compact = roots.length > 1;
  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center gap-2 px-3',
        file
          ? 'h-40 border-b border-line bg-paper/50 sm:h-48'
          : 'mx-auto h-40 w-full max-w-sm [mask-image:radial-gradient(ellipse,black_48%,transparent_72%)]',
      )}
      style={{
        backgroundImage:
          'radial-gradient(circle, color-mix(in srgb, var(--ink) 10%, transparent) 0.8px, transparent 1px)',
        backgroundSize: '16px 16px',
        backgroundPosition: 'center',
      }}
    >
      {roots.length ? (
        roots.map((root) => (
          <div
            key={root.id}
            style={{ '--root-hue': themeHue(root.theme) } as CSSProperties}
            className="flex w-full items-center justify-center text-[hsl(var(--root-hue)_36%_46%)] dark:text-[hsl(var(--root-hue)_36%_70%)]"
          >
            <Branches compact={compact} left />
            <span
              className={cn(
                'max-w-[52%] truncate rounded-lg border border-current/35 bg-surface',
                compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm',
              )}
            >
              <span className="font-medium text-ink">{root.text || t('Untitled', '未命名')}</span>
            </span>
            <Branches compact={compact} left={false} />
          </div>
        ))
      ) : (
        <div className="flex w-full items-center justify-center text-accent" aria-hidden="true">
          <Branches compact={false} left />
          <span className="h-9 w-18 rounded-xl border border-accent/50 bg-accent-soft" />
          <Branches compact={false} left={false} />
        </div>
      )}
      {roots.length > 0 && file && file.rootCount > roots.length && (
        <span className="absolute right-3 bottom-2 font-mono text-xs text-muted">
          +{file.rootCount - roots.length}
        </span>
      )}
    </div>
  );
}
