import { useEffect, useLayoutEffect, useRef } from 'react';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { MINDMAP_THEMES, type MindMapNode } from '../../lib/mindmap';
import { PlusIcon } from '../icons';
import { InlineLatex } from './InlineLatex';
import { MM_GLASS } from './mindmapStyles';

interface MindMapOutlineProps {
  nodes: MindMapNode[];
  locked: boolean;
  selectedId: string | null;
  editingId: string | null;
  fontFamily: string;
  onSelect: (id: string) => void;
  onStartEdit: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onFinishEdit: () => void;
  onToggleCollapse: (id: string) => void;
  onAddRoot: () => void;
  onAddChild: (id: string) => void;
}

function themeHue(theme: number | undefined): number {
  const index = Math.max(0, Math.min(MINDMAP_THEMES.length - 1, theme ?? 0));
  return MINDMAP_THEMES[index]?.hue ?? 201;
}

function OutlineRichText({ text }: { text: string }) {
  const parts = text.split(/(\$[^$\n]+\$)/g);
  return (
    <>
      {parts.map((part, index) => {
        if (part.length > 2 && part.startsWith('$') && part.endsWith('$')) {
          return <InlineLatex key={`${index}-${part}`} source={part.slice(1, -1)} />;
        }
        return <span key={`${index}-text`}>{part}</span>;
      })}
    </>
  );
}

function OutlineEditor({
  node,
  fontFamily,
  root,
  onChange,
  onFinish,
}: {
  node: MindMapNode;
  fontFamily: string;
  root: boolean;
  onChange: (text: string) => void;
  onFinish: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.max(root ? 46 : 30, element.scrollHeight)}px`;
  }, [node.text, root]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let selected = false;
    // The tail end of a double-click can restore focus to the row/body after
    // the editor mounts. Retry briefly so the caret actually stays in the
    // textarea, without resetting the caret on every retry.
    const timers = [0, 60, 180].map((delay) =>
      window.setTimeout(() => {
        const current = ref.current;
        if (!current) return;
        if (document.activeElement !== current) current.focus({ preventScroll: true });
        if (!selected) {
          selected = true;
          const end = current.value.length;
          current.setSelectionRange(end, end);
        }
      }, delay),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && ref.current?.contains(target)) return;
      onFinish();
    };
    const onPointerUp = () => {
      const current = ref.current;
      if (current && document.activeElement !== current) {
        current.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, [onFinish]);

  const insertPlainText = (pasted: string) => {
    const element = ref.current;
    if (!element || !pasted) return;
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    const next = `${element.value.slice(0, start)}${pasted}${element.value.slice(end)}`.slice(
      0,
      2000,
    );
    const caret = Math.min(next.length, start + pasted.length);
    const previousScrollTop = element.scrollTop;
    onChange(next);
    window.requestAnimationFrame(() => {
      const current = ref.current;
      if (!current) return;
      current.setSelectionRange(caret, caret);
      current.scrollTop = previousScrollTop;
      window.scrollTo(0, 0);
    });
  };

  return (
    <textarea
      ref={ref}
      value={node.text}
      onChange={(event) => onChange(event.target.value)}
      onPaste={(event) => {
        event.preventDefault();
        event.stopPropagation();
        insertPlainText(event.clipboardData.getData('text/plain'));
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault();
          onFinish();
        }
      }}
      rows={1}
      maxLength={2000}
      aria-label={t('Node text', '节点文字')}
      className="min-h-[1.6em] w-full resize-none overflow-hidden bg-transparent p-0 caret-current outline-none"
      style={{
        fontFamily,
        fontSize: root ? 18 : 14,
        fontWeight: root ? 600 : 450,
        lineHeight: 1.55,
      }}
    />
  );
}

interface OutlineRowProps extends Omit<MindMapOutlineProps, 'nodes' | 'onAddRoot'> {
  node: MindMapNode;
  depth: number;
  root: boolean;
  childCount: number;
  childMap: Map<string | null, MindMapNode[]>;
}

function OutlineRow({
  node,
  depth,
  root,
  childCount,
  childMap,
  locked,
  selectedId,
  editingId,
  fontFamily,
  onSelect,
  onStartEdit,
  onTextChange,
  onFinishEdit,
  onToggleCollapse,
  onAddChild,
}: OutlineRowProps) {
  const children = childMap.get(node.id) ?? [];
  const expanded = !node.collapsed;
  const selected = selectedId === node.id;
  const editing = editingId === node.id;
  const shared = (node.extraParentIds?.length ?? 0) > 0;
  const hue = themeHue(node.theme);
  const editTimer = useRef(0);

  useEffect(() => () => window.clearTimeout(editTimer.current), []);

  const requestEdit = () => {
    window.clearTimeout(editTimer.current);
    editTimer.current = window.setTimeout(() => {
      if (!locked) onStartEdit(node.id);
    }, 0);
  };

  return (
    <div className="relative">
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-selected={selected}
        aria-expanded={childCount > 0 ? expanded : undefined}
        tabIndex={0}
        onMouseDown={(event) => {
          // Keep the browser from stealing focus back to the row after the
          // inline editor mounts on the second click of a double-click.
          event.preventDefault();
        }}
        onClick={(event) => {
          if (event.detail >= 2) {
            event.preventDefault();
            event.stopPropagation();
            requestEdit();
            return;
          }
          onSelect(node.id);
        }}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (editingId !== node.id) requestEdit();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            requestEdit();
          } else if (event.key === 'ArrowRight' && childCount > 0 && node.collapsed) {
            event.preventDefault();
            onToggleCollapse(node.id);
          } else if (event.key === 'ArrowLeft' && childCount > 0 && !node.collapsed) {
            event.preventDefault();
            onToggleCollapse(node.id);
          }
        }}
        className={cn(
          'group flex cursor-default items-center gap-2 rounded-xl px-2.5 py-2 transition-colors',
          selected
            ? 'bg-[rgb(var(--mm-hover)/0.07)] ring-1 ring-inset ring-[rgb(var(--mm-ink)/0.14)]'
            : 'hover:bg-[rgb(var(--mm-hover)/0.045)]',
        )}
      >
        {childCount > 0 ? (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onToggleCollapse(node.id);
            }}
            aria-label={
              expanded ? t('Collapse children', '收起子节点') : t('Expand children', '展开子节点')
            }
            title={expanded ? t('Collapse', '收起') : t('Expand', '展开')}
            className="flex size-5 shrink-0 items-center justify-center rounded-md text-[rgb(var(--mm-ink)/0.42)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.07)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={cn('transition-transform', expanded && 'rotate-90')}
              aria-hidden="true"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        ) : (
          <span className="size-5 shrink-0" aria-hidden="true" />
        )}

        {root ? (
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ backgroundColor: `hsl(${hue} 56% 48%)` }}
            aria-hidden="true"
          />
        ) : null}

        <div className="min-w-0 flex-1">
          {editing ? (
            <OutlineEditor
              node={node}
              root={root}
              fontFamily={fontFamily}
              onChange={(text) => onTextChange(node.id, text)}
              onFinish={onFinishEdit}
            />
          ) : (
            <div
              className={cn(
                'whitespace-pre-wrap break-words',
                root
                  ? 'text-[18px] font-semibold leading-[1.5] text-[rgb(var(--mm-ink-strong))]'
                  : depth === 1
                    ? 'text-[14px] font-medium leading-[1.6] text-[rgb(var(--mm-ink))]'
                    : 'text-[13px] leading-[1.65] text-[rgb(var(--mm-ink)/0.82)]',
              )}
              style={{ fontFamily }}
            >
              {node.text.trim() ? (
                <OutlineRichText text={node.text} />
              ) : (
                <span className="italic opacity-45">{t('Untitled', '未命名')}</span>
              )}
            </div>
          )}
        </div>

        {!editing ? (
          <div className="flex shrink-0 items-center gap-1">
            {shared ? (
              <span className="rounded-md bg-[rgb(var(--mm-hover)/0.06)] px-1.5 py-0.5 text-[8px] font-medium text-[rgb(var(--mm-ink)/0.48)]">
                {t('Shared', '共')}
              </span>
            ) : null}
            {childCount > 0 && node.collapsed ? (
              <span className="rounded-md bg-[rgb(var(--mm-hover)/0.06)] px-1.5 py-0.5 font-mono text-[8px] text-[rgb(var(--mm-ink)/0.46)]">
                {childCount}
              </span>
            ) : null}
            {!locked ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onAddChild(node.id);
                }}
                aria-label={t('Add child', '添加子节点')}
                title={t('Add child', '添加子节点')}
                className="flex size-6 items-center justify-center rounded-md text-[rgb(var(--mm-ink)/0.32)] opacity-60 transition-all hover:bg-[rgb(var(--mm-hover)/0.07)] hover:text-[rgb(var(--mm-ink-strong))] focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
              >
                <PlusIcon size={13} />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {expanded && children.length > 0 ? (
        <div className="relative ml-[22px] border-l border-[rgb(var(--mm-hover)/0.10)] pl-1.5">
          {children.map((child) => (
            <OutlineRow
              key={child.id}
              node={child}
              depth={depth + 1}
              root={false}
              childCount={(childMap.get(child.id) ?? []).length}
              childMap={childMap}
              locked={locked}
              selectedId={selectedId}
              editingId={editingId}
              fontFamily={fontFamily}
              onSelect={onSelect}
              onStartEdit={onStartEdit}
              onTextChange={onTextChange}
              onFinishEdit={onFinishEdit}
              onToggleCollapse={onToggleCollapse}
              onAddChild={onAddChild}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function MindMapOutline({
  nodes,
  locked,
  selectedId,
  editingId,
  fontFamily,
  onSelect,
  onStartEdit,
  onTextChange,
  onFinishEdit,
  onToggleCollapse,
  onAddRoot,
  onAddChild,
}: MindMapOutlineProps) {
  const childMap = new Map<string | null, MindMapNode[]>();
  const order = new Map(nodes.map((node, index) => [node.id, index]));
  for (const node of nodes) {
    const siblings = childMap.get(node.parentId) ?? [];
    siblings.push(node);
    childMap.set(node.parentId, siblings);
  }
  const roots = [...(childMap.get(null) ?? [])].sort(
    (a, b) => (a.y ?? 0) - (b.y ?? 0) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
  );

  return (
    <div
      data-mm-ui
      className="mm-outline-safe-top absolute inset-0 z-20 touch-pan-y overflow-y-auto overflow-x-hidden bg-[var(--mm-page-bg)] px-3 pb-24 pt-20 sm:px-6 sm:pt-24"
    >
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3 px-1">
          <div>
            <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-[rgb(var(--mm-ink)/0.38)]">
              {t('Outline view', '大纲视图')}
            </p>
            <p className="mt-1 text-[10px] text-[rgb(var(--mm-ink)/0.46)]">
              {roots.length} {t('roots', '个根节点')} · {nodes.length}{' '}
              {t('nodes', '个节点')}
            </p>
          </div>
          {!locked ? (
            <button
              type="button"
              onClick={onAddRoot}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-[rgb(var(--mm-glass-border)/0.14)] bg-[rgb(var(--mm-glass-bg)/0.52)] px-2.5 text-[9px] font-semibold text-[rgb(var(--mm-ink)/0.68)] shadow-sm transition-colors hover:bg-[rgb(var(--mm-glass-bg)/0.72)] hover:text-[rgb(var(--mm-ink-strong))]"
            >
              <PlusIcon size={13} />
              {t('Root', '根节点')}
            </button>
          ) : null}
        </header>

        {roots.length === 0 ? (
          <div
            className={cn(
              MM_GLASS,
              'rounded-3xl border border-[rgb(var(--mm-glass-border)/0.12)] bg-[rgb(var(--mm-glass-bg)/0.5)] px-6 py-12 text-center',
            )}
          >
            <p className="text-[13px] font-medium">{t('Nothing outlined yet.', '大纲还是空的。')}</p>
            <p className="mt-1 text-[10px] leading-relaxed text-[rgb(var(--mm-ink)/0.48)]">
              {t(
                'Create a root idea to start outlining.',
                '创建一个根节点开始整理大纲。',
              )}
            </p>
            {!locked ? (
              <button
                type="button"
                onClick={onAddRoot}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-3 py-2 text-[10px] font-semibold text-[rgb(var(--mm-glass-bg))]"
              >
                <PlusIcon size={13} />
                {t('Create root', '创建根节点')}
              </button>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            {roots.map((root) => (
              <div
                key={root.id}
                className={cn(
                  MM_GLASS,
                  'rounded-3xl border border-[rgb(var(--mm-glass-border)/0.11)] bg-[rgb(var(--mm-glass-bg)/0.48)] p-2 shadow-[0_12px_40px_rgba(24,27,22,0.05)] sm:p-3',
                )}
              >
                <OutlineRow
                  node={root}
                  depth={0}
                  root
                  childCount={(childMap.get(root.id) ?? []).length}
                  childMap={childMap}
                  locked={locked}
                  selectedId={selectedId}
                  editingId={editingId}
                  fontFamily={fontFamily}
                  onSelect={onSelect}
                  onStartEdit={onStartEdit}
                  onTextChange={onTextChange}
                  onFinishEdit={onFinishEdit}
                  onToggleCollapse={onToggleCollapse}
                  onAddChild={onAddChild}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
