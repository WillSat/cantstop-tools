import type { ReactNode, RefObject } from 'react';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { MINDMAP_THEMES, type MindMapNode } from '../../lib/mindmap';
import { CopyIcon, PasteIcon, TrashIcon } from '../icons';
import { ChildIcon, HighlightIcon, MoveDownIcon, MoveUpIcon, SiblingIcon } from './MindMapIcons';
import { COPY_SHORTCUT, PASTE_SHORTCUT, themeLabel } from './mindmapEditorChrome';

function NodeMenuButton({
  icon,
  label,
  shortcut,
  onClick,
  disabled,
  danger,
}: {
  icon: ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const title = shortcut ? `${label} · ${shortcut}` : label;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={cn(
        'flex h-9 w-full select-none items-center gap-1 rounded-md px-1.5 text-[rgb(var(--mm-ink)/0.62)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-30',
        danger && 'hover:bg-danger/10 hover:text-danger',
      )}
    >
      <span className="flex size-[14px] shrink-0 items-center justify-center">{icon}</span>
      <span className="min-w-0 flex-1 whitespace-nowrap text-left text-[9px] font-medium leading-none">
        {label}
      </span>
      {shortcut ? (
        <kbd className="rounded border border-[rgb(var(--mm-glass-border)/0.14)] bg-[rgb(var(--mm-glass-bg)/0.45)] px-1 py-0 font-mono text-[6px] leading-[9px] text-[rgb(var(--mm-ink)/0.40)]">
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}

export interface MindMapNodeMenuProps {
  menuRef: RefObject<HTMLDivElement | null>;
  selected: MindMapNode | null;
  isGroupSelection: boolean;
  locked: boolean;
  canMoveSiblingUp: boolean;
  canMoveSiblingDown: boolean;
  onAddSharedChildren: () => void;
  onDeleteGroup: () => void;
  onAddChild: () => void;
  onAddSibling: () => void;
  onMoveSelectedSibling: (direction: -1 | 1) => void;
  onCopySelectedNode: () => void;
  onPasteNode: () => void;
  onToggleSelectedHighlight: () => void;
  onDeleteSelected: () => void;
  onSetRootTheme: (rootId: string, theme: number) => void;
}

/** Floating toolbar shown next to the selected node on the canvas. */
export function MindMapNodeMenu({
  menuRef,
  selected,
  isGroupSelection,
  locked,
  canMoveSiblingUp,
  canMoveSiblingDown,
  onAddSharedChildren,
  onDeleteGroup,
  onAddChild,
  onAddSibling,
  onMoveSelectedSibling,
  onCopySelectedNode,
  onPasteNode,
  onToggleSelectedHighlight,
  onDeleteSelected,
  onSetRootTheme,
}: MindMapNodeMenuProps) {
  return (
    <div
      ref={menuRef}
      role="toolbar"
      aria-label={t('Selected node actions', '选中节点操作')}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      className="mm-glass pointer-events-auto absolute z-30 flex max-h-[calc(100dvh-112px)] w-[116px] max-w-[calc(100vw-24px)] flex-col items-stretch gap-0 overflow-y-auto rounded-lg bg-[rgb(var(--mm-glass-bg)/var(--mm-glass-alpha))] p-1 shadow-[0_10px_28px_rgba(24,27,22,0.16)]"
      style={{ left: 0, top: 0 }}
    >
      <div style={{ display: isGroupSelection ? 'contents' : 'none' }}>
        <NodeMenuButton
          icon={<ChildIcon />}
          label={t('Shared child', '共子节点')}
          onClick={onAddSharedChildren}
        />
        <NodeMenuButton
          icon={<TrashIcon size={17} />}
          label={t('Delete', '删除')}
          shortcut="⇧⌫"
          onClick={onDeleteGroup}
          danger
        />
      </div>
      <div style={{ display: isGroupSelection ? 'none' : 'contents' }}>
        <NodeMenuButton
          icon={<ChildIcon />}
          label={t('Child', '子节点')}
          shortcut="Tab"
          onClick={onAddChild}
        />
        <NodeMenuButton
          icon={<SiblingIcon />}
          label={t('Sibling', '同级')}
          shortcut="Enter"
          onClick={onAddSibling}
          disabled={selected?.parentId === null}
        />
        <span className="h-px w-full shrink-0 bg-[rgb(var(--mm-hover)/0.12)]" aria-hidden="true" />
        <NodeMenuButton
          icon={<MoveUpIcon />}
          label={t('Move up', '上移')}
          shortcut="Alt+↑"
          onClick={() => onMoveSelectedSibling(-1)}
          disabled={locked || !canMoveSiblingUp}
        />
        <NodeMenuButton
          icon={<MoveDownIcon />}
          label={t('Move down', '下移')}
          shortcut="Alt+↓"
          onClick={() => onMoveSelectedSibling(1)}
          disabled={locked || !canMoveSiblingDown}
        />
        <NodeMenuButton
          icon={<CopyIcon size={17} />}
          label={selected?.parentId === null ? t('Copy root', '复制根') : t('Copy', '复制')}
          shortcut={COPY_SHORTCUT}
          onClick={onCopySelectedNode}
        />
        <NodeMenuButton
          icon={<PasteIcon size={17} />}
          label={t('Paste', '粘贴')}
          shortcut={PASTE_SHORTCUT}
          onClick={onPasteNode}
          disabled={!selected}
        />
        {selected?.parentId !== null ? (
          <NodeMenuButton
            icon={<HighlightIcon />}
            label={
              selected?.highlighted ? t('Remove highlight', '取消突出') : t('Highlight', '突出')
            }
            shortcut="Alt+H"
            onClick={onToggleSelectedHighlight}
          />
        ) : null}
        <span className="h-px w-full shrink-0 bg-[rgb(var(--mm-hover)/0.12)]" aria-hidden="true" />
        <NodeMenuButton
          icon={<TrashIcon size={17} />}
          label={t('Delete', '删除')}
          shortcut="⇧⌫"
          onClick={onDeleteSelected}
          danger
        />
      </div>

      {selected?.parentId === null && !isGroupSelection ? (
        <>
          <span
            className="h-px w-full shrink-0 bg-[rgb(var(--mm-hover)/0.12)]"
            aria-hidden="true"
          />
          <div className="px-1.5 pb-1.5 pt-1">
            <p className="mb-1 text-[7px] font-medium uppercase tracking-[0.12em] text-[rgb(var(--mm-ink)/0.38)]">
              {t('Theme', '主题')}
            </p>
            <div
              role="radiogroup"
              aria-label={t('Root color theme', '根节点颜色主题')}
              className="grid grid-cols-6 gap-1"
            >
              {MINDMAP_THEMES.map((theme, index) => (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={(selected.theme ?? 0) === index}
                  aria-label={t(`Use ${theme.name[0]} theme`, `使用${theme.name[1]}主题`)}
                  title={themeLabel(index)}
                  disabled={locked}
                  onClick={() => onSetRootTheme(selected.id, index)}
                  className={cn(
                    'aspect-square rounded-full border transition-transform hover:scale-110 disabled:pointer-events-none disabled:opacity-35',
                    (selected.theme ?? 0) === index
                      ? 'border-[rgb(var(--mm-ink)/0.6)] ring-2 ring-black/10'
                      : 'border-[rgb(var(--mm-glass-border)/0.15)]',
                  )}
                  style={{ backgroundColor: `hsl(${theme.hue} 56% 48%)` }}
                />
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
