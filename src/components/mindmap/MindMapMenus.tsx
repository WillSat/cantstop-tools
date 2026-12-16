import { createPortal } from 'react-dom';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { PlusIcon } from '../icons';
import { MM_GLASS as GLASS } from './mindmapStyles';
import { themeHue } from './mindmapEditorChrome';

export interface MindMapRootPageSummary {
  id: string;
  text: string;
  theme: number;
  descendants: number;
  large: boolean;
}

export interface MindMapRootPagesMenuProps {
  roots: MindMapRootPageSummary[];
  activeRootId: string | null;
  position: { left: number; top: number };
  locked: boolean;
  portalTarget: HTMLElement | null;
  onSelect: (rootId: string) => void;
  onAddRoot: () => void;
}

/** Portalled list of root pages and the “new root page” action. */
export function MindMapRootPagesMenu({
  roots,
  activeRootId,
  position,
  locked,
  portalTarget,
  onSelect,
  onAddRoot,
}: MindMapRootPagesMenuProps) {
  return createPortal(
    <div
      data-mm-root-menu
      data-mm-ui
      role="menu"
      aria-label={t('Pages', '页面')}
      className={cn(
        GLASS,
        'pointer-events-auto fixed z-[80] max-h-[min(62vh,460px)] w-[min(78vw,288px)] overflow-y-auto rounded-2xl p-1.5 text-[13px] !bg-[rgb(var(--mm-glass-bg)/0.97)]',
      )}
      style={{ left: position.left, top: position.top }}
    >
      <p className="px-2.5 pb-1 pt-1 text-[11px] uppercase tracking-[0.12em] text-[rgb(var(--mm-ink)/0.62)]">
        {t('Pages', '页面')}
      </p>
      {roots.map((root) => (
        <button
          key={root.id}
          type="button"
          role="menuitem"
          onClick={() => onSelect(root.id)}
          className={cn(
            'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)]',
            root.id === activeRootId
              ? 'bg-[rgb(var(--mm-hover)/0.07)] text-[rgb(var(--mm-ink-strong))]'
              : 'text-[rgb(var(--mm-ink)/0.68)]',
          )}
        >
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: `hsl(${themeHue(root.theme)} 46% 46%)` }}
          />
          <span className="min-w-0 flex-1 truncate">{root.text}</span>
          <span className="shrink-0 font-mono text-[11px] text-[rgb(var(--mm-ink)/0.64)]">
            {root.descendants + 1}
          </span>
          {root.large ? (
            <span className="shrink-0 rounded-full bg-[rgb(var(--mm-hover)/0.08)] px-1.5 py-0.5 text-[10px] uppercase tracking-[0.08em] text-[rgb(var(--mm-ink)/0.42)]">
              {t('paged', '分页')}
            </span>
          ) : null}
        </button>
      ))}
      <span className="my-1 block h-px bg-[rgb(var(--mm-hover)/0.08)]" />
      <button
        type="button"
        role="menuitem"
        disabled={locked}
        onClick={onAddRoot}
        className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[rgb(var(--mm-ink)/0.66)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-30"
      >
        <PlusIcon size={13} />
        {t('New root page', '新建根节点页面')}
      </button>
    </div>,
    portalTarget ?? document.body,
  );
}

export interface MindMapExportMenuProps {
  exporting: boolean;
  onExportJson: () => void;
  onExportImage: () => void;
  onExportPdf: () => void;
}

/** Export dropdown anchored under the top bar. */
export function MindMapExportMenu({
  exporting,
  onExportJson,
  onExportImage,
  onExportPdf,
}: MindMapExportMenuProps) {
  const items: Array<[string, () => void]> = [
    [t('Download JSON', '下载为 JSON'), onExportJson],
    [t('Export image', '导出为图片'), onExportImage],
    [t('Export PDF', '导出 PDF'), onExportPdf],
  ];
  return (
    <div
      data-mm-export
      role="menu"
      aria-label={t('Export', '导出')}
      className={cn(
        GLASS,
        'pointer-events-auto absolute right-3 lg:left-3 lg:right-auto top-full z-40 mt-2 w-[192px] rounded-2xl p-1.5 text-[13px] !bg-[rgb(var(--mm-glass-bg)/0.97)]',
      )}
    >
      {items.map(([label, action]) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          disabled={exporting}
          onClick={action}
          className="flex h-9 w-full items-center rounded-lg px-2.5 text-left text-[rgb(var(--mm-ink)/0.68)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-40"
        >
          {label}
        </button>
      ))}
      {exporting ? (
        <p className="px-2.5 pb-1 pt-1 text-xs text-[rgb(var(--mm-ink)/0.4)]">
          {t('Exporting…', '导出中…')}
        </p>
      ) : null}
    </div>
  );
}
