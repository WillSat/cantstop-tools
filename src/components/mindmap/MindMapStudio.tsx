import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { t } from '../../lib/i18n';
import { useTheme, type ResolvedTheme, type ThemePreference } from '../../hooks/useTheme';
import {
  ArrowLeftIcon,
  CopyIcon,
  DownloadIcon,
  LockIcon,
  PasteIcon,
  PlusIcon,
  TrashIcon,
  UnlockIcon,
} from '../icons';
import { useToast } from '../ui/Toast';
import { clamp, cn, uid } from '../../lib/utils';
import { MM_GLASS as GLASS, MM_GLASS_BUTTON as GLASS_BUTTON } from './mindmapStyles';
import { MindMapOverview } from './MindMapOverview';
import { InlineLatex } from './InlineLatex';
import { downloadBlobFile, renderMindMapImage } from '../../lib/mindmapExport';
import { subscribeLatexMetrics } from '../../lib/latexMetrics';
import { MindMapThemeToggle } from './MindMapThemeToggle';
import { MindMapOutline } from './MindMapOutline';
import {
  CANVAS_BACKGROUNDS,
  CANVAS_PATTERNS,
  DEFAULT_APPEARANCE,
  MINDMAP_FONTS,
  MINDMAP_THEMES,
  canvasBackgroundColor,
  canvasFontFamily,
  createMindMapFile,
  descendantCounts,
  descendantsOf,
  exportMindMap,
  layoutMindMap,
  listMindMapFiles,
  loadMindMapFile,
  rootOf,
  saveMindMapFile,
  type MindMapFileRecord,
  type CanvasPatternId,
  type MindMapAppearance,
  type MindMapFileSummary,
  type MindMapNode,
  type PositionedNode,
} from '../../lib/mindmap';

type SaveState = 'saved' | 'saving' | 'error';

type ZoomMode = 'transform' | 'css-zoom';
type ViewMode = 'canvas' | 'outline';
const ZOOM_MODE_KEY = 'cantstop-mindmap-zoom-mode-v2';
const VIEW_MODE_KEY = 'cantstop-mindmap-view-mode';
const IS_MAC_PLATFORM =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const MOD_LABEL = IS_MAC_PLATFORM ? '⌘' : 'Ctrl+';
const COPY_SHORTCUT = `${MOD_LABEL}C`;
const PASTE_SHORTCUT = `${MOD_LABEL}V`;

function readZoomMode(): ZoomMode {
  try {
    return localStorage.getItem(ZOOM_MODE_KEY) === 'css-zoom' ? 'css-zoom' : 'transform';
  } catch {
    return 'transform';
  }
}

function readViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_MODE_KEY) === 'outline' ? 'outline' : 'canvas';
  } catch {
    return 'canvas';
  }
}



interface SafariGestureEvent extends Event {
  readonly scale: number;
  readonly clientX?: number;
  readonly clientY?: number;
}

interface NodeClipboardPayload {
  app: 'cantstop-mindmap-clipboard';
  version: 1;
  rootId: string;
  nodes: MindMapNode[];
}

const NODE_CLIPBOARD_APP = 'cantstop-mindmap-clipboard';

function parseNodeClipboard(value: unknown): NodeClipboardPayload | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (raw.app !== NODE_CLIPBOARD_APP || raw.version !== 1) return null;
  if (typeof raw.rootId !== 'string' || !Array.isArray(raw.nodes)) return null;
  if (raw.nodes.length === 0 || raw.nodes.length > 5000) return null;

  const nodes: MindMapNode[] = [];
  const seen = new Set<string>();
  for (const entry of raw.nodes) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    if (typeof record.id !== 'string' || !record.id || seen.has(record.id)) continue;
    if (record.parentId !== null && typeof record.parentId !== 'string') continue;
    if (typeof record.text !== 'string') continue;
    seen.add(record.id);
    const extraParentIds = Array.isArray(record.extraParentIds)
      ? record.extraParentIds.filter(
          (id): id is string => typeof id === 'string' && id !== record.id,
        )
      : undefined;
    nodes.push({
      id: record.id,
      parentId: (record.parentId as string | null | undefined) ?? null,
      rootId: typeof record.rootId === 'string' ? record.rootId : record.id,
      text: record.text.slice(0, 2000),
      collapsed: record.collapsed === true,
      ...(extraParentIds && extraParentIds.length > 0
        ? { extraParentIds: Array.from(new Set(extraParentIds)) }
        : {}),
      ...(typeof record.x === 'number' && Number.isFinite(record.x) ? { x: record.x } : {}),
      ...(typeof record.y === 'number' && Number.isFinite(record.y) ? { y: record.y } : {}),
      ...(typeof record.theme === 'number' && Number.isFinite(record.theme)
        ? { theme: Math.max(0, Math.min(MINDMAP_THEMES.length - 1, Math.round(record.theme))) }
        : {}),
    });
  }

  const byId = new Map(nodes.map((node) => [node.id, node]));
  const root = byId.get(raw.rootId);
  if (!root) return null;
  const children = new Map<string, MindMapNode[]>();
  for (const node of nodes) {
    if (node.id === root.id) continue;
    if (!node.parentId || !byId.has(node.parentId)) return null;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const reachable = new Set<string>([root.id]);
  const queue = [root.id];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const child of children.get(current) ?? []) {
      if (!reachable.has(child.id)) {
        reachable.add(child.id);
        queue.push(child.id);
      }
    }
  }
  if (reachable.size !== nodes.length) return null;
  return { app: NODE_CLIPBOARD_APP, version: 1, rootId: root.id, nodes };
}

function buildNodeClipboardPayload(
  nodes: MindMapNode[],
  rootId: string,
): NodeClipboardPayload | null {
  const ids = descendantsOf(nodes, rootId);
  if (!ids.has(rootId)) return null;
  const subtree = nodes.filter((node) => ids.has(node.id));
  return {
    app: NODE_CLIPBOARD_APP,
    version: 1,
    rootId,
    nodes: subtree,
  };
}

function materializeClipboardPayload(
  payload: NodeClipboardPayload,
  destinationParent: MindMapNode | null,
  destinationRootId: string,
  rootPosition?: { x: number; y: number },
): { nodes: MindMapNode[]; newRootId: string } {
  const idMap = new Map(payload.nodes.map((node) => [node.id, uid()]));
  const newRootId = idMap.get(payload.rootId)!;
  const destinationParentId = destinationParent?.id ?? null;
  const nodes = payload.nodes.map((node) => {
    const isSourceRoot = node.id === payload.rootId;
    const newId = idMap.get(node.id)!;
    const parentId = isSourceRoot
      ? destinationParentId
      : node.parentId
        ? (idMap.get(node.parentId) ?? null)
        : null;
    const rootId = destinationParent ? destinationRootId : newRootId;
    const extraParentIds = node.extraParentIds
      ?.map((id) => idMap.get(id))
      .filter((id): id is string => Boolean(id) && id !== newId && id !== parentId);
    const next: MindMapNode = {
      id: newId,
      parentId,
      rootId,
      text: node.text,
      ...(node.collapsed ? { collapsed: true } : {}),
      ...(extraParentIds && extraParentIds.length > 0
        ? { extraParentIds: Array.from(new Set(extraParentIds)) }
        : {}),
    };
    if (!destinationParent && isSourceRoot) {
      next.theme = node.theme ?? 0;
      next.x = rootPosition?.x ?? node.x ?? 0;
      next.y = rootPosition?.y ?? node.y ?? 0;
    }
    return next;
  });
  return { nodes, newRootId };
}

async function writeTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the legacy path */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.left = '-100000px';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

async function readTextFromClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
  } catch {
    /* permission denied */
  }
  return null;
}

const IS_SAFARI = (() => {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    (/Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\//.test(ua)) ||
    /CriOS\/|FxiOS\//.test(ua)
  );
})();

function themeHue(index: number): number {
  return MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, index))]?.hue ?? 201;
}

function OutlineViewIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 6h3M10 6h10M4 12h3M10 12h10M4 18h3M10 18h7" />
      <circle cx="4" cy="6" r="0.6" fill="currentColor" />
      <circle cx="4" cy="12" r="0.6" fill="currentColor" />
      <circle cx="4" cy="18" r="0.6" fill="currentColor" />
    </svg>
  );
}

function CanvasViewIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="8.5" width="6" height="7" rx="2" />
      <rect x="15.5" y="2.5" width="6" height="5" rx="1.5" />
      <rect x="15.5" y="9.5" width="6" height="5" rx="1.5" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1.5" />
      <path d="M8.5 12h2.5M11 5v14M11 5h4.5M11 12h4.5M11 19h4.5" />
    </svg>
  );
}

function themeLabel(index: number): string {
  const theme = MINDMAP_THEMES[Math.max(0, Math.min(MINDMAP_THEMES.length - 1, index))] ?? MINDMAP_THEMES[0];
  return t(theme.name[0], theme.name[1]);
}

function formatFileDate(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString();
}

function patternPreview(pattern: string): CSSProperties {
  const line = 'rgba(30, 34, 28, 0.3)';
  if (pattern === 'dots') {
    return {
      backgroundImage: `radial-gradient(circle, ${line} 1px, transparent 1.2px)`,
      backgroundSize: '6px 6px',
    };
  }
  if (pattern === 'horizontal') {
    return {
      backgroundImage: `repeating-linear-gradient(0deg, ${line} 0 1px, transparent 1px 5px)`,
    };
  }
  if (pattern === 'diagonal') {
    return {
      backgroundImage: `repeating-linear-gradient(45deg, ${line} 0 1px, transparent 1px 5px)`,
    };
  }
  if (pattern === 'grid') {
    return {
      backgroundImage: `linear-gradient(0deg, ${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
      backgroundSize: '6px 6px',
    };
  }
  return {};
}

function CanvasPattern({ pattern, dark }: { pattern: CanvasPatternId; dark: boolean }) {
  if (pattern === 'none') return null;
  const id = `mm-canvas-${pattern}`;
  const dot = dark ? 'rgba(236,233,224,0.2)' : 'rgba(30,34,28,0.2)';
  const line = dark ? 'rgba(236,233,224,0.14)' : 'rgba(30,34,28,0.14)';
  return (
    <svg
      className="mm-canvas-pattern pointer-events-none absolute left-0 top-0 overflow-visible"
      width="1"
      height="1"
      aria-hidden="true"
    >
      <defs>
        {pattern === 'dots' ? (
          <pattern id={id} width="30" height="30" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill={dot} />
          </pattern>
        ) : null}
        {pattern === 'horizontal' ? (
          <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M0 0H16" stroke={line} strokeWidth="1" fill="none" />
          </pattern>
        ) : null}
        {pattern === 'diagonal' ? (
          <pattern id={id} width="16" height="16" patternUnits="userSpaceOnUse">
            <path d="M0 16 16 0" stroke={line} strokeWidth="1" fill="none" />
          </pattern>
        ) : null}
        {pattern === 'grid' ? (
          <pattern id={id} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M0 0H28M0 0V28" stroke={line} strokeWidth="1" fill="none" />
          </pattern>
        ) : null}
      </defs>
      <rect x="-50000" y="-50000" width="100000" height="100000" fill={`url(#${id})`} />
    </svg>
  );
}

function rootVisual(index: number): CSSProperties {
  const hue = themeHue(index);
  return {
    background: `hsl(${hue} 44% 42%)`,
    color: '#fffdf5',
    boxShadow: `0 32px 76px hsl(${hue} 24% 16% / 0.2)`,
  };
}

function childVisual(index: number, depth: number): CSSProperties {
  const hue = themeHue(index);
  const step = Math.min(3, Math.max(0, depth - 1));
  const lightness = 85 + step * 3;
  return {
    background: `hsl(${hue} 34% ${lightness}%)`,
    border: `2px solid hsl(${hue} 30% 32% / 0.24)`,
    color: `hsl(${hue} 30% 18%)`,
    boxShadow: '0 20px 48px rgba(24, 27, 22, 0.1)',
  };
}

function nodeTextStyle(depth: number, fontFamily: string): CSSProperties {
  return {
    fontFamily,
    fontSize: depth === 0 ? 32 : 25,
    fontWeight: depth === 0 ? 600 : 500,
    lineHeight: depth === 0 ? 1.25 : 1.3,
  };
}

function RichText({ text }: { text: string }) {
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

interface NodeCardProps {
  item: PositionedNode;
  selected: boolean;
  editing: boolean;
  onSelect: (id: string, additive: boolean) => void;
  onEdit: (id: string) => void;
  onTextChange: (id: string, text: string) => void;
  onCommitEdit: () => void;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>, item: PositionedNode) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  descendantCount: number;
  fontFamily: string;
  locked: boolean;
  minimalZoom: boolean;
  onFocus: (id: string) => void;
  onToggleCollapse: (id: string) => void;
  onUndo: () => void;
}

function NodeCard({
  item,
  selected,
  editing,
  onSelect,
  onEdit,
  onTextChange,
  onCommitEdit,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  descendantCount,
  fontFamily,
  locked,
  minimalZoom,
  onFocus,
  onToggleCollapse,
  onUndo,
}: NodeCardProps) {
  const root = item.depth === 0;
  const visual = root
    ? rootVisual(item.theme)
    : childVisual(item.theme, item.depth);
  const surfaceColor = String(visual.background ?? '');
  const multiline = item.multiline;
  const hue = themeHue(item.theme);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const scrollThumbRef = useRef<HTMLDivElement>(null);

  const updateScrollThumb = useCallback(() => {
    const scroller = scrollerRef.current;
    const thumb = scrollThumbRef.current;
    if (!scroller || !thumb) return;
    const overflow = scroller.scrollHeight - scroller.clientHeight;
    if (overflow <= 1) {
      thumb.style.opacity = '0';
      return;
    }
    const rail = Math.max(0, scroller.clientHeight - 16);
    const height = Math.max(32, (rail * scroller.clientHeight) / scroller.scrollHeight);
    const top = 8 + (scroller.scrollTop / overflow) * (rail - height);
    thumb.style.height = `${height}px`;
    thumb.style.transform = `translateY(${top}px)`;
    thumb.style.opacity = '1';
  }, []);

  useLayoutEffect(() => {
    updateScrollThumb();
  }, [
    editing,
    fontFamily,
    item.height,
    item.node.text,
    item.width,
    multiline,
    updateScrollThumb,
  ]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(updateScrollThumb);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [updateScrollThumb]);

  useEffect(() => {
    if (!editing) return;
    const element = textareaRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.select();
    window.scrollTo(0, 0);
  }, [editing]);

  useEffect(() => {
    if (!editing) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        textareaRef.current?.contains(target)
      ) {
        return;
      }
      onCommitEdit();
    };
    const onPointerUp = () => {
      const element = textareaRef.current;
      if (element && document.activeElement !== element) {
        element.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerUp, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerUp, true);
    };
  }, [editing, onCommitEdit]);

  const style: CSSProperties = {
    left: item.x,
    top: item.y,
    width: item.width,
    height: item.height,
    transform: 'translate(-50%, -50%)',
    ...visual,
    ...(selected
      ? {
          outline: `4px solid hsl(${hue} 60% 52% / 0.85)`,
          outlineOffset: 6,
        }
      : null),
  };

  const insertPlainText = (pasted: string) => {
    const element = textareaRef.current;
    if (!element || !pasted) return;
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    const next = `${element.value.slice(0, start)}${pasted}${element.value.slice(end)}`.slice(
      0,
      2000,
    );
    const caret = Math.min(next.length, start + pasted.length);
    const previousScrollTop = element.scrollTop;
    onTextChange(item.node.id, next);
    window.requestAnimationFrame(() => {
      const current = textareaRef.current;
      if (!current) return;
      current.setSelectionRange(caret, caret);
      current.scrollTop = previousScrollTop;
      window.scrollTo(0, 0);
    });
  };

  return (
    <div
      data-mm-node
      data-mm-root={root ? 'true' : undefined}
      className={cn(
        'absolute select-none rounded-[32px]',
        'cursor-default',
      )}
      style={style}
      onPointerDown={(event) => {
        event.stopPropagation();
        onPointerDown(event, item);
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={(event) => {
        event.stopPropagation();
        if (locked || minimalZoom) {
          onFocus(item.node.id);
          return;
        }
        onSelect(item.node.id, event.metaKey || event.ctrlKey);
      }}
      onDoubleClick={(event) => {
        event.stopPropagation();
        if (!locked && !minimalZoom) onEdit(item.node.id);
      }}
      onContextMenu={(event) => {
        if (editing) return;
        event.preventDefault();
        event.stopPropagation();
        onFocus(item.node.id);
      }}
    >
      {descendantCount > 0 ? (
        <button
          type="button"
          aria-expanded={!item.node.collapsed}
          aria-label={
            item.node.collapsed
              ? t(`Expand ${descendantCount} descendants`, `展开 ${descendantCount} 个子孙节点`)
              : t(`Collapse descendants`, '收起所有子节点')
          }
          title={
            item.node.collapsed
              ? t(`Expand ${descendantCount} nodes`, `展开 ${descendantCount} 个节点`)
              : t('Collapse children', '收起子节点')
          }
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onToggleCollapse(item.node.id);
          }}
          className={cn(
            'absolute top-1/2 z-20 flex -translate-y-1/2 items-center justify-center gap-px rounded-full border font-mono font-semibold leading-none transition-[filter] hover:brightness-95',
            item.node.collapsed
              ? '-right-10 h-10 min-w-10 px-2 text-[16px] shadow-[0_6px_20px_rgba(24,27,22,0.2)]'
              : '-right-8 h-8 min-w-8 px-1 text-[14px] shadow-[0_4px_12px_rgba(24,27,22,0.14)]',
            root ? 'border-white/25' : 'border-[rgb(var(--mm-glass-border)/0.10)]',
          )}
          style={{
            backgroundColor: surfaceColor,
            color: root ? '#fffdf5' : `hsl(${hue} 30% 18%)`,
          }}
        >
          <svg
            width={item.node.collapsed ? 16 : 14}
            height={item.node.collapsed ? 16 : 14}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={item.node.collapsed ? undefined : 'rotate-180'}
          >
            <path d="m9 6 6 6-6 6" />
          </svg>
          {item.node.collapsed ? <span>{descendantCount}</span> : null}
        </button>
      ) : null}

      {root ? (
        <span
          className="pointer-events-none absolute right-6 top-5 flex gap-1 opacity-45"
          aria-hidden="true"
        >
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="size-[6px] rounded-full bg-current" />
          ))}
        </span>
      ) : null}

      <div
        className={cn(
          'flex h-full min-w-0 flex-col',
          root
            ? multiline
              ? 'p-4'
              : 'px-8 pb-5 pt-4'
            : multiline
              ? 'p-4'
              : 'px-8 py-4',
        )}
      >
        {root ? (
          <p
            className="mb-1 shrink-0 text-[16px] font-medium uppercase tracking-[0.18em] opacity-55"
            style={{ fontFamily }}
          >
            {t('Root', '根节点')}
          </p>
        ) : null}
        <div className="relative min-h-0 flex-1">
          <div
            ref={scrollerRef}
            data-mm-scroll
            onScroll={updateScrollThumb}
            className={cn(
              'mm-node-scroll h-full overflow-y-auto touch-pan-y',
              editing && 'select-text',
              !editing && 'flex flex-col [justify-content:safe_center]',
            )}
          >
          {editing ? (
            <textarea
              ref={textareaRef}
              value={item.node.text}
              onChange={(event) => onTextChange(item.node.id, event.target.value)}
              onPaste={(event) => {
                event.preventDefault();
                event.stopPropagation();
                insertPlainText(event.clipboardData.getData('text/plain'));
              }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
              onDoubleClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => {
                event.stopPropagation();
                if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
                  event.preventDefault();
                  onUndo();
                } else if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  onCommitEdit();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  onCommitEdit();
                }
              }}
              rows={1}
              maxLength={2000}
              aria-label={t('Node text', '节点文字')}
              className="h-full min-h-[2.4em] w-full select-text resize-none overflow-y-auto bg-transparent p-0 caret-current outline-none placeholder:text-current/40 [scrollbar-width:thin]"
              style={nodeTextStyle(item.depth, fontFamily)}
            />
          ) : item.node.text.trim() ? (
            <div
              className={cn('w-full', multiline ? 'text-left' : 'text-center')}
              style={nodeTextStyle(item.depth, fontFamily)}
            >
              {item.node.text.split('\n').map((line, index) => (
                <Fragment key={index}>
                  {index > 0 ? (
                    <div
                      className="my-[6px] h-0.5 w-full"
                      style={{
                        backgroundColor: root
                          ? 'hsl(0 0% 100% / 0.22)'
                          : `hsl(${hue} 30% 34% / 0.16)`,
                      }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <p className="min-h-[0.9em] whitespace-pre-wrap break-words">
                    {line ? <RichText text={line} /> : null}
                  </p>
                </Fragment>
              ))}
            </div>
          ) : (
            <p
              className={multiline ? 'text-left' : 'text-center'}
              style={nodeTextStyle(item.depth, fontFamily)}
            >
              {t('Untitled', '未命名')}
            </p>
          )}
          </div>
          <div
            ref={scrollThumbRef}
            aria-hidden="true"
            className="pointer-events-none absolute right-1 top-0 w-[4px] rounded-full bg-[rgb(var(--mm-ink)/0.18)] opacity-0 transition-opacity"
            style={{ height: 0 }}
          />
        </div>
      </div>
    </div>
  );
}

function ChildIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 4v7a3 3 0 0 0 3 3h8" />
      <path d="m14 10 4 4-4 4" />
      <path d="M6 4v4" opacity="0.35" />
    </svg>
  );
}

function SiblingIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h6" />
      <path d="M11 7v10" />
      <path d="M11 9h6M11 15h6" />
      <path d="m15 6 3 3-3 3" opacity="0.45" />
    </svg>
  );
}


function MoveUpIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
    </svg>
  );
}

function MoveDownIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="m6 13 6 6 6-6" />
    </svg>
  );
}

function FitViewIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
      <path d="m6 6 3 3M18 6l-3 3M6 18l3-3M18 18l-3-3" opacity="0.55" />
    </svg>
  );
}

function SmartFoldIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16M4 19h16" />
      <path d="m9 8 3 3 3-3M9 16l3-3 3 3" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="6" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="18" cy="12" r="1.6" />
    </svg>
  );
}

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
  danger,
  iconOnly = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        GLASS_BUTTON,
        iconOnly && 'h-9! w-9! justify-center gap-0 px-0!',
        danger && 'hover:bg-red-500/10 hover:text-red-700',
      )}
    >
      {icon}
      {!iconOnly ? <span className="hidden sm:inline">{label}</span> : null}
    </button>
  );
}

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
        'flex h-6 w-full select-none items-center gap-1 rounded-md px-1.5 text-[rgb(var(--mm-ink)/0.62)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-30',
        danger && 'hover:bg-red-500/10 hover:text-red-700',
      )}
    >
      <span className="flex size-[14px] shrink-0 items-center justify-center">{icon}</span>
      <span className="min-w-0 flex-1 whitespace-nowrap text-left text-[9px] font-medium leading-none">{label}</span>
      {shortcut ? (
        <kbd className="rounded border border-[rgb(var(--mm-glass-border)/0.14)] bg-[rgb(var(--mm-glass-bg)/0.45)] px-1 py-0 font-mono text-[6px] leading-[9px] text-[rgb(var(--mm-ink)/0.40)]">
          {shortcut}
        </kbd>
      ) : null}
    </button>
  );
}

interface MindMapEditorProps {
  file: MindMapFileRecord;
  initialRootEdit?: boolean;
  onBack: () => void;
  onFileSaved: (record: MindMapFileRecord) => void;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  onThemeChange: (theme: ThemePreference) => void;
}

function MindMapEditor({
  file,
  initialRootEdit = false,
  onBack,
  onFileSaved,
  theme,
  resolvedTheme,
  onThemeChange,
}: MindMapEditorProps) {
  const toast = useToast();
  // A hot update can remount the editor while the parent still holds the file
  // snapshot from before the latest autosave. Rehydrate from storage so typed
  // content is never replaced by that stale snapshot.
  const initialFileRef = useRef<MindMapFileRecord | null>(null);
  const initialViewportAppliedRef = useRef(false);
  if (!initialFileRef.current) initialFileRef.current = loadMindMapFile(file.id) ?? file;
  const initialFile = initialFileRef.current;
  const firstRootId =
    initialFile.nodes.find((node) => node.parentId === null)?.id ?? null;
  const [nodes, setNodes] = useState<MindMapNode[]>(initialFile.nodes);
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const undoRef = useRef<MindMapNode[] | null>(initialRootEdit ? initialFile.nodes : null);
  const fileRef = useRef<MindMapFileRecord>(initialFile);
  const [fileState, setFileState] = useState<MindMapFileRecord>(initialFile);

  const [selectedId, setSelectedId] = useState<string | null>(
    initialRootEdit ? firstRootId : null,
  );
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(
    initialRootEdit ? firstRootId : null,
  );
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [latexVersion, setLatexVersion] = useState(0);
  const [zoomMode, setZoomMode] = useState<ZoomMode>(readZoomMode);
  const [viewMode, setViewMode] = useState<ViewMode>(readViewMode);
  const [nodeMenuOpen, setNodeMenuOpen] = useState(false);
  const [minimalZoom, setMinimalZoom] = useState(false);
  const [locked, setLocked] = useState(initialFile.locked);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const [appearance, setAppearance] = useState<MindMapAppearance>(
    initialFile.appearance ?? DEFAULT_APPEARANCE,
  );

  // Safari's compact/glass toolbar samples theme-color; keep it aligned with
  // the canvas while this editor is mounted.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const color = canvasBackgroundColor(appearance.background, resolvedTheme === 'dark');
    const timer = window.setTimeout(() => meta.setAttribute('content', color), 0);
    return () => {
      window.clearTimeout(timer);
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#0e0f0d' : '#f5f2ea');
    };
  }, [appearance.background, resolvedTheme]);

  useLayoutEffect(() => {
    // Safari 26 paints its compact glass toolbar from the document background
    // behind the fixed canvas. Keep html/body in sync so the top strip bleeds
    // the canvas colour instead of the site paper colour.
    const color = canvasBackgroundColor(appearance.background, resolvedTheme === 'dark');
    const root = document.documentElement;
    const body = document.body;
    const previousRoot = root.style.backgroundColor;
    const previousBody = body.style.backgroundColor;
    root.style.backgroundColor = color;
    body.style.backgroundColor = color;
    return () => {
      root.style.backgroundColor = previousRoot;
      body.style.backgroundColor = previousBody;
    };
  }, [appearance.background, resolvedTheme]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const body = document.body;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    root.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousRootOverflow;
      body.style.overflow = previousBodyOverflow;
    };
  }, []);

  useEffect(() => {
    const resetScroll = () => {
      if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
      const root = document.documentElement;
      const body = document.body;
      if (root.scrollTop !== 0) root.scrollTop = 0;
      if (root.scrollLeft !== 0) root.scrollLeft = 0;
      if (body.scrollTop !== 0) body.scrollTop = 0;
      if (body.scrollLeft !== 0) body.scrollLeft = 0;
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest('[data-mm-ui]') || target.closest('[data-mm-scroll]') || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      resetScroll();
    };
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('scroll', onScroll, true);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('scroll', resetScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('scroll', onScroll, true);
      visualViewport?.removeEventListener('scroll', resetScroll);
    };
  }, []);
  const appearanceRef = useRef<MindMapAppearance>(appearance);
  appearanceRef.current = appearance;

  useEffect(
    () => subscribeLatexMetrics(() => setLatexVersion((value) => value + 1)),
    [],
  );

  const layout = useMemo(
    () => layoutMindMap(nodes, canvasFontFamily(appearance.font), editingId),
    [appearance.font, editingId, latexVersion, nodes],
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(initialFile.name);

  const shellRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const zoomLayerRef = useRef<HTMLDivElement>(null);
  const zoomLabelRef = useRef<HTMLSpanElement>(null);
  const viewportRef = useRef({ x: 0, y: 0, z: 1 });
  const persistRef = useRef<(list: MindMapNode[]) => void>(() => {});
  const viewportSaveTimerRef = useRef(0);
  const minimalZoomRef = useRef(false);
  const viewportAnimationRef = useRef(0);
  const rasterTimerRef = useRef(0);
  const previousSizeRef = useRef({ width: 0, height: 0 });
  const trackpadWheelRef = useRef(false);
  const lastWheelAtRef = useRef(0);
  const safariPinchRef = useRef<{
    active: boolean;
    scale: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const pinchWheelRef = useRef<{ x: number; y: number; at: number } | null>(null);
  const panRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    x: number;
    y: number;
  } | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    id: string;
    clientX: number;
    clientY: number;
    x: number;
    y: number;
    width: number;
    height: number;
    moved: boolean;
    raf: number;
    pending: { x: number; y: number } | null;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const selected = nodes.find((node) => node.id === selectedId) ?? null;
  const selectedRoot = selected ? rootOf(nodes, selected.id) : null;
  const childCounts = useMemo(() => descendantCounts(nodes), [nodes]);
  const siblingNodes = selected
    ? nodes.filter((node) => node.parentId === selected.parentId)
    : [];
  const siblingIndex = selected
    ? siblingNodes.findIndex((node) => node.id === selected.id)
    : -1;
  const canMoveSiblingUp =
    selected?.parentId !== null && siblingIndex > 0;
  const canMoveSiblingDown =
    selected?.parentId !== null && siblingIndex >= 0 && siblingIndex < siblingNodes.length - 1;
  const selectedNode = layout.nodes.find((entry) => entry.node.id === selectedId) ?? null;
  const groupSelection = groupIds.filter((id) => nodes.some((node) => node.id === id));
  const isGroupSelection = groupSelection.length >= 2;
  const selectedNodeRef = useRef<PositionedNode | null>(null);
  selectedNodeRef.current = selectedNode;
  const groupSelectionRef = useRef<string[]>([]);
  groupSelectionRef.current = groupSelection;
  const layoutNodesRef = useRef<PositionedNode[]>([]);
  layoutNodesRef.current = layout.nodes;
  const floatingMenuRef = useRef<HTMLDivElement>(null);
  const nodeClipboardRef = useRef<NodeClipboardPayload | null>(null);

  const pushUndo = useCallback(() => {
    undoRef.current = nodesRef.current;
  }, []);

  const selectNode = useCallback(
    (id: string, additive: boolean) => {
      if (locked) return;
      setEditingId(null);
      if (!additive) {
        setGroupIds([]);
        setSelectedId(id);
        return;
      }
      const base = groupIds.length > 0 ? groupIds : selectedId ? [selectedId] : [];
      const exists = base.includes(id);
      const next = exists ? base.filter((entry) => entry !== id) : [...base, id];
      setGroupIds(next);
      setSelectedId(exists ? next[next.length - 1] ?? id : id);
    },
    [groupIds, locked, selectedId],
  );

  const addSharedChildren = useCallback(() => {
    if (locked || groupSelection.length < 2) return;
    const current = nodesRef.current;
    const parents = groupSelection.filter((id) =>
      current.some((node) => node.id === id),
    );
    if (parents.length < 2) return;
    const primary = current.find((node) => node.id === parents[parents.length - 1]);
    if (!primary) return;
    const root = primary.parentId === null ? primary : rootOf(current, primary.id);
    if (!root) return;
    pushUndo();
    const newId = uid();
    const shared: MindMapNode = {
      id: newId,
      parentId: primary.id,
      rootId: root.id,
      text: t('New idea', '新想法'),
      extraParentIds: parents.filter((id) => id !== primary.id),
    };
    setNodes((list) => [
      ...list.map((node) =>
        node.id === primary.id ? { ...node, collapsed: false } : node,
      ),
      shared,
    ]);
    setGroupIds([]);
    setSelectedId(newId);
    setEditingId(newId);
  }, [groupSelection, locked, pushUndo]);

  const deleteGroup = useCallback(() => {
    if (locked || groupSelection.length < 2) return;
    pushUndo();
    const current = nodesRef.current;
    const doomed = new Set<string>();
    for (const id of groupSelection) {
      for (const descendant of descendantsOf(current, id)) doomed.add(descendant);
    }
    setNodes((list) => list.filter((node) => !doomed.has(node.id)));
    setGroupIds([]);
    setSelectedId(null);
    setEditingId(null);
  }, [groupSelection, locked, pushUndo]);

  const undo = useCallback(() => {
    const previous = undoRef.current;
    if (locked || !previous) return;
    undoRef.current = null;
    setNodes(previous);
    setEditingId(null);
    setGroupIds([]);
    setSelectedId((current) =>
      current && previous.some((node) => node.id === current) ? current : null,
    );
    setGuides({ x: null, y: null });
  }, [locked]);

  useEffect(() => {
    if (!selectedRoot) setThemeOpen(false);
  }, [selectedRoot]);

  useEffect(() => {
    if (!themeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-theme]')) {
        setThemeOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [themeOpen]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-settings]')) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  useEffect(() => {
    if (!exportOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target as HTMLElement | null)?.closest('[data-mm-export]')) {
        setExportOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [exportOpen]);

  const positionFloatingMenu = useCallback(() => {
    const menu = floatingMenuRef.current;
    const shell = shellRef.current;
    const node = selectedNodeRef.current;
    if (!menu || !shell) return;
    const viewport = viewportRef.current;
    const menuWidth = menu.offsetWidth || 148;
    const menuHeight = menu.offsetHeight || 200;
    const padding = 12;
    const gap = 8;

    let left: number;
    let right: number;
    let top: number;
    let bottom: number;
    const selectedGroup = groupSelectionRef.current;
    if (selectedGroup.length >= 2) {
      const grouped = layoutNodesRef.current.filter((entry) =>
        selectedGroup.includes(entry.node.id),
      );
      if (grouped.length < 2) return;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const entry of grouped) {
        minX = Math.min(minX, entry.x - entry.width / 2);
        maxX = Math.max(maxX, entry.x + entry.width / 2);
        minY = Math.min(minY, entry.y - entry.height / 2);
        maxY = Math.max(maxY, entry.y + entry.height / 2);
      }
      left = viewport.x + minX * viewport.z;
      right = viewport.x + maxX * viewport.z;
      top = viewport.y + minY * viewport.z;
      bottom = viewport.y + maxY * viewport.z;
    } else {
      if (!node) return;
      left = viewport.x + (node.x - node.width / 2) * viewport.z;
      right = viewport.x + (node.x + node.width / 2) * viewport.z;
      top = viewport.y + (node.y - node.height / 2) * viewport.z;
      bottom = viewport.y + (node.y + node.height / 2) * viewport.z;
    }

    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;
    const clampX = (value: number) =>
      clamp(value, padding, Math.max(padding, shell.clientWidth - menuWidth - padding));
    const clampY = (value: number) =>
      clamp(value, 72, Math.max(72, shell.clientHeight - menuHeight - padding));

    let menuLeft: number;
    let menuTop: number;
    const rightLeft = right + gap;
    const leftLeft = left - gap - menuWidth;
    if (rightLeft + menuWidth <= shell.clientWidth - padding) {
      // Default: attach to the right side of the node.
      menuLeft = rightLeft;
      menuTop = clampY(centerY - menuHeight / 2);
    } else if (leftLeft >= padding) {
      // Right side is occluded by the viewport; fall back to the left.
      menuLeft = leftLeft;
      menuTop = clampY(centerY - menuHeight / 2);
    } else if (top - gap - menuHeight >= 72) {
      // Neither side fits; prefer above.
      menuLeft = clampX(centerX - menuWidth / 2);
      menuTop = top - gap - menuHeight;
    } else {
      // Last resort: below.
      menuLeft = clampX(centerX - menuWidth / 2);
      menuTop = clampY(bottom + gap);
    }
    menu.style.left = `${menuLeft}px`;
    menu.style.top = `${menuTop}px`;
  }, []);

  const applyViewport = useCallback((next: { x: number; y: number; z: number }) => {
    viewportRef.current = next;
    const shell = shellRef.current;
    if (shell) {
      const hidePattern = next.z < 0.8;
      const minimal = next.z < 0.4;
      if (shell.classList.contains('mm-hide-pattern') !== hidePattern) {
        shell.classList.toggle('mm-hide-pattern', hidePattern);
      }
      if (shell.classList.contains('mm-minimal-zoom') !== minimal) {
        shell.classList.toggle('mm-minimal-zoom', minimal);
      }
      if (minimalZoomRef.current !== minimal) {
        minimalZoomRef.current = minimal;
        setMinimalZoom(minimal);
      }
    }
    if (worldRef.current) {
      if (zoomMode === 'transform') {
        worldRef.current.style.transform = `translate(${next.x}px, ${next.y}px) scale(${next.z})`;
        worldRef.current.style.willChange = 'transform';
        if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
        rasterTimerRef.current = window.setTimeout(() => {
          const world = worldRef.current;
          if (world) world.style.willChange = 'auto';
          rasterTimerRef.current = 0;
        }, 180);
      } else {
        worldRef.current.style.transform = `translate(${next.x}px, ${next.y}px)`;
        worldRef.current.style.willChange = 'auto';
        if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
        rasterTimerRef.current = 0;
      }
    }
    if (zoomLayerRef.current) {
      zoomLayerRef.current.style.zoom = zoomMode === 'css-zoom' ? String(next.z) : '1';
    }
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(next.z * 100)}%`;
    }
    if (viewportSaveTimerRef.current) window.clearTimeout(viewportSaveTimerRef.current);
    viewportSaveTimerRef.current = window.setTimeout(() => {
      viewportSaveTimerRef.current = 0;
      persistRef.current(nodesRef.current);
    }, 450);
    positionFloatingMenu();
  }, [positionFloatingMenu, zoomMode]);

  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_MODE_KEY, zoomMode);
    } catch {
      /* storage unavailable */
    }
    applyViewport(viewportRef.current);
  }, [applyViewport, zoomMode]);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      /* storage unavailable */
    }
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'canvas' || !minimalZoom) return;
    setEditingId(null);
    setGroupIds([]);
    setSelectedId(null);
    setNodeMenuOpen(false);
    setThemeOpen(false);
    setSettingsOpen(false);
    setExportOpen(false);
  }, [minimalZoom, viewMode]);

  const cancelViewportAnimation = useCallback(() => {
    if (viewportAnimationRef.current) {
      window.cancelAnimationFrame(viewportAnimationRef.current);
      viewportAnimationRef.current = 0;
    }
  }, []);

  const toggleViewMode = useCallback(() => {
    setViewMode((current) => (current === 'canvas' ? 'outline' : 'canvas'));
    setEditingId(null);
    setGroupIds([]);
    setNodeMenuOpen(false);
    setThemeOpen(false);
    setSettingsOpen(false);
    setExportOpen(false);
    setGuides({ x: null, y: null });
    cancelViewportAnimation();
  }, [cancelViewportAnimation]);

  const animateViewport = useCallback(
    (target: { x: number; y: number; z: number }, duration = 380) => {
      cancelViewportAnimation();
      const start = viewportRef.current;
      const startTime = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        applyViewport({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          z: start.z + (target.z - start.z) * eased,
        });
        if (progress < 1) {
          viewportAnimationRef.current = window.requestAnimationFrame(step);
        } else {
          viewportAnimationRef.current = 0;
        }
      };
      viewportAnimationRef.current = window.requestAnimationFrame(step);
    },
    [applyViewport, cancelViewportAnimation],
  );

  const focusNode = useCallback(
    (id: string) => {
      const positioned = layout.nodes.find((entry) => entry.node.id === id);
      const shell = shellRef.current;
      if (!positioned || !shell) return;
      const zoom = viewportRef.current.z;
      cancelViewportAnimation();
      animateViewport({
        z: zoom,
        x: shell.clientWidth / 2 - positioned.x * zoom,
        y: shell.clientHeight / 2 - positioned.y * zoom,
      });
      setGroupIds([]);
      setSelectedId(null);
      setEditingId(null);
      setNodeMenuOpen(false);
    },
    [animateViewport, cancelViewportAnimation, layout.nodes],
  );

  const ensureNodeVisibleForEditing = useCallback(
    (id: string) => {
      const positioned = layout.nodes.find((entry) => entry.node.id === id);
      const shell = shellRef.current;
      if (!positioned || !shell) return;
      const viewport = viewportRef.current;
      const marginX = 56;
      const marginTop = 104;
      const marginBottom = 120;
      const left = viewport.x + (positioned.x - positioned.width / 2) * viewport.z;
      const right = viewport.x + (positioned.x + positioned.width / 2) * viewport.z;
      const top = viewport.y + (positioned.y - positioned.height / 2) * viewport.z;
      const bottom = viewport.y + (positioned.y + positioned.height / 2) * viewport.z;
      let dx = 0;
      let dy = 0;
      if (right - left > shell.clientWidth - marginX * 2) {
        dx = shell.clientWidth / 2 - (left + right) / 2;
      } else if (left < marginX) {
        dx = marginX - left;
      } else if (right > shell.clientWidth - marginX) {
        dx = shell.clientWidth - marginX - right;
      }
      if (bottom - top > shell.clientHeight - marginTop - marginBottom) {
        dy = shell.clientHeight / 2 - (top + bottom) / 2;
      } else if (top < marginTop) {
        dy = marginTop - top;
      } else if (bottom > shell.clientHeight - marginBottom) {
        dy = shell.clientHeight - marginBottom - bottom;
      }
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        cancelViewportAnimation();
        applyViewport({
          x: viewport.x + dx,
          y: viewport.y + dy,
          z: viewport.z,
        });
      }
    },
    [applyViewport, cancelViewportAnimation, layout.nodes],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      cancelViewportAnimation();
      const shell = shellRef.current;
      if (!shell) return;
      const rect = shell.getBoundingClientRect();
      const current = viewportRef.current;
      const nextZoom = clamp(current.z * factor, 0.1, 2.2);
      const localX = clientX - rect.left;
      const localY = clientY - rect.top;
      const worldX = (localX - current.x) / current.z;
      const worldY = (localY - current.y) / current.z;
      applyViewport({
        z: nextZoom,
        x: localX - worldX * nextZoom,
        y: localY - worldY * nextZoom,
      });
    },
    [applyViewport, cancelViewportAnimation],
  );

  const fitToNodes = useCallback(
    (list: MindMapNode[], minimumZoom = 0.1) => {
      const shell = shellRef.current;
      if (!shell) return;
      const nextLayout = layoutMindMap(
        list,
        canvasFontFamily(appearanceRef.current.font),
      );
      if (nextLayout.nodes.length === 0) return;
      const width = shell.clientWidth;
      const height = shell.clientHeight;
      const horizontalPadding = width > 700 ? 190 : 54;
      const verticalPadding = height > 700 ? 170 : 120;
      const boundsWidth = Math.max(1, nextLayout.bounds.maxX - nextLayout.bounds.minX);
      const boundsHeight = Math.max(1, nextLayout.bounds.maxY - nextLayout.bounds.minY);
      const zoom = clamp(
        Math.min(
          (width - horizontalPadding * 2) / boundsWidth,
          (height - verticalPadding * 2) / boundsHeight,
        ),
        minimumZoom,
        1.06,
      );
      const centerX = (nextLayout.bounds.minX + nextLayout.bounds.maxX) / 2;
      const centerY = (nextLayout.bounds.minY + nextLayout.bounds.maxY) / 2;
      animateViewport({
        z: zoom,
        x: width / 2 - centerX * zoom,
        y: height / 2 - centerY * zoom,
      });
    },
    [animateViewport],
  );

  useLayoutEffect(() => {
    if (initialViewportAppliedRef.current) return;
    initialViewportAppliedRef.current = true;
    const saved = initialFileRef.current?.viewport;
    if (saved) {
      applyViewport(saved);
      return;
    }
    fitToNodes(nodesRef.current, 0.1);
  }, [applyViewport, fitToNodes]);


  useEffect(() => {
    const previousBody = document.body.style.overflow;
    const previousHtml = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousBody;
      document.documentElement.style.overflow = previousHtml;
    };
  }, []);

  useEffect(
    () => () => {
      cancelViewportAnimation();
      if (rasterTimerRef.current) window.clearTimeout(rasterTimerRef.current);
    },
    [cancelViewportAnimation],
  );

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;

    const pinchFrom = (
      fromClientX: number,
      fromClientY: number,
      toClientX: number,
      toClientY: number,
      factor: number,
    ) => {
      const rect = shell.getBoundingClientRect();
      const viewport = viewportRef.current;
      const fromX = fromClientX - rect.left;
      const fromY = fromClientY - rect.top;
      const worldX = (fromX - viewport.x) / viewport.z;
      const worldY = (fromY - viewport.y) / viewport.z;
      const nextZ = clamp(viewport.z * factor, 0.1, 2.2);
      cancelViewportAnimation();
      applyViewport({
        z: nextZ,
        x: toClientX - rect.left - worldX * nextZ,
        y: toClientY - rect.top - worldY * nextZ,
      });
    };

    const onWheel = (event: WheelEvent) => {
      const target = event.target as HTMLElement | null;
      // Menus have their own scrolling.
      if (target?.closest('[data-mm-ui]')) return;
      const scroller = target?.closest<HTMLElement>('[data-mm-scroll]');
      if (scroller && scroller.scrollHeight > scroller.clientHeight) return;
      const now = performance.now();
      const unit =
        event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? shell.clientHeight : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      const gestureActive = safariPinchRef.current?.active === true;

      // Safari gestures also emit ctrl-wheel events. Keep their horizontal
      // component as pan, but let the gesture own the scale.
      if (event.ctrlKey && gestureActive) {
        event.preventDefault();
        if (Math.abs(dx) > 0.01) {
          const current = viewportRef.current;
          applyViewport({ x: current.x - dx, y: current.y - dy, z: current.z });
        }
        return;
      }

      const trackpadLike = Math.abs(dx) > 0.4 || (Math.abs(dy) > 0 && Math.abs(dy) < 50);
      if (now - lastWheelAtRef.current > 180) {
        trackpadWheelRef.current = trackpadLike;
      } else if (trackpadLike) {
        trackpadWheelRef.current = true;
      }
      lastWheelAtRef.current = now;

      event.preventDefault();
      cancelViewportAnimation();

      if (event.ctrlKey) {
        trackpadWheelRef.current = true;
        const previous = pinchWheelRef.current;
        const continuous = previous && now - previous.at < 240;
        const factor = Math.exp(-event.deltaY * 0.01);
        pinchFrom(
          continuous ? previous.x : event.clientX,
          continuous ? previous.y : event.clientY,
          event.clientX,
          event.clientY,
          factor,
        );
        // Two-finger horizontal movement can accompany a pinch.
        if (Math.abs(dx) > 0.01) {
          const current = viewportRef.current;
          applyViewport({ x: current.x - dx, y: current.y, z: current.z });
        }
        pinchWheelRef.current = { x: event.clientX, y: event.clientY, at: now };
        return;
      }

      if (IS_SAFARI || trackpadWheelRef.current) {
        const current = viewportRef.current;
        applyViewport({
          x: current.x - dx,
          y: current.y - dy,
          z: current.z,
        });
        return;
      }

      const factor = Math.exp(-event.deltaY * 0.0015);
      zoomAt(event.clientX, event.clientY, factor);
    };

    const gestureTarget = (event: Event): HTMLElement | null =>
      event.target instanceof HTMLElement ? event.target : null;
    const onGestureStart = (event: Event) => {
      if (gestureTarget(event)?.closest('[data-mm-ui]')) return;
      event.preventDefault();
      const gesture = event as SafariGestureEvent;
      safariPinchRef.current = {
        active: true,
        scale: gesture.scale,
        clientX: gesture.clientX ?? shell.clientWidth / 2,
        clientY: gesture.clientY ?? shell.clientHeight / 2,
      };
    };
    const onGestureChange = (event: Event) => {
      const current = safariPinchRef.current;
      if (!current?.active) return;
      event.preventDefault();
      const gesture = event as SafariGestureEvent;
      const factor = gesture.scale / current.scale;
      const nextX = gesture.clientX ?? current.clientX;
      const nextY = gesture.clientY ?? current.clientY;
      pinchFrom(current.clientX, current.clientY, nextX, nextY, factor);
      current.scale = gesture.scale;
      current.clientX = nextX;
      current.clientY = nextY;
    };
    const onGestureEnd = (event: Event) => {
      event.preventDefault();
      safariPinchRef.current = null;
    };

    shell.addEventListener('wheel', onWheel, { passive: false });
    shell.addEventListener('gesturestart', onGestureStart, { passive: false });
    shell.addEventListener('gesturechange', onGestureChange, { passive: false });
    shell.addEventListener('gestureend', onGestureEnd, { passive: false });
    return () => {
      shell.removeEventListener('wheel', onWheel);
      shell.removeEventListener('gesturestart', onGestureStart);
      shell.removeEventListener('gesturechange', onGestureChange);
      shell.removeEventListener('gestureend', onGestureEnd);
    };
  }, [applyViewport, cancelViewportAnimation, zoomAt]);

  const persist = useCallback(
    (list: MindMapNode[], immediateStatus = false) => {
      const current = fileRef.current;
      const rootRaw = list.find((node) => node.parentId === null)?.text.trim() ?? '';
      const rootText = rootRaw.replace(/\$[^$]*\$/g, '').replace(/\s+/g, ' ').trim();
      const nextName =
        current.autoName && rootText
          ? rootText.slice(0, 80)
          : current.autoName
            ? t('Untitled map', '未命名导图')
            : current.name;
      const next: MindMapFileRecord = {
        ...current,
        name: nextName,
        appearance: appearanceRef.current,
        nodeCount: list.length,
        rootCount: list.filter((node) => node.parentId === null).length,
        updatedAt: new Date().toISOString(),
        viewport: viewportRef.current,
        nodes: list,
      };
      const saved = saveMindMapFile(next);
      if (saved) {
        fileRef.current = saved;
        setFileState(saved);
        onFileSaved(saved);
        if (immediateStatus) setSaveState('saved');
        return true;
      }
      setSaveState('error');
      return false;
    },
    [onFileSaved],
  );
  persistRef.current = persist;

  useEffect(
    () => () => {
      if (viewportSaveTimerRef.current) window.clearTimeout(viewportSaveTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = {
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      };
      const previous = previousSizeRef.current;
      if (previous.width > 0 && previous.height > 0) {
        const viewport = viewportRef.current;
        applyViewport({
          ...viewport,
          x: viewport.x + (next.width - previous.width) / 2,
          y: viewport.y + (next.height - previous.height) / 2,
        });
      }
      previousSizeRef.current = next;
    });
    observer.observe(shell);
    return () => observer.disconnect();
  }, [applyViewport]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ok = persist(nodes);
      setSaveState(ok ? 'saved' : 'error');
    }, 120);
    return () => window.clearTimeout(timer);
  }, [nodes, persist]);

  useEffect(() => {
    return () => {
      persist(nodesRef.current);
    };
  }, [persist]);

  useEffect(() => {
    const current = fileRef.current;
    if (current.appearance === appearance) return;
    const next = {
      ...current,
      appearance,
      viewport: viewportRef.current,
      nodes: nodesRef.current,
    };
    const saved = saveMindMapFile(next);
    if (saved) {
      fileRef.current = saved;
      setFileState(saved);
      onFileSaved(saved);
      setSaveState('saved');
    } else {
      setSaveState('error');
    }
  }, [appearance, onFileSaved]);

  useEffect(() => {
    const flush = () => {
      persist(nodesRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [persist]);

  const worldPointFromClient = useCallback((clientX: number, clientY: number) => {
    const shell = shellRef.current;
    if (!shell) return { x: 0, y: 0 };
    const rect = shell.getBoundingClientRect();
    const viewport = viewportRef.current;
    return {
      x: (clientX - rect.left - viewport.x) / viewport.z,
      y: (clientY - rect.top - viewport.y) / viewport.z,
    };
  }, []);

  const viewportCenter = useCallback(() => {
    const shell = shellRef.current;
    if (!shell) return { x: 0, y: 0 };
    return worldPointFromClient(
      shell.getBoundingClientRect().left + shell.clientWidth / 2,
      shell.getBoundingClientRect().top + shell.clientHeight / 2,
    );
  }, [worldPointFromClient]);

  const updateNodeText = useCallback((id: string, text: string) => {
    setNodes((current) =>
      current.map((node) => (node.id === id ? { ...node, text: text.slice(0, 2000) } : node)),
    );
  }, []);

  const finishEditing = useCallback(() => {
    setEditingId(null);
  }, []);

  const addRoot = useCallback(
    (point?: { x: number; y: number }) => {
      if (locked) return;
      setGroupIds([]);
      const center = point ?? viewportCenter();
      pushUndo();
      const rootCount = nodesRef.current.filter((node) => node.parentId === null).length;
      const id = uid();
      const next: MindMapNode = {
        id,
        parentId: null,
        rootId: id,
        text: t('New root', '新根节点'),
        x: center.x + (point ? 0 : rootCount * 72),
        y: center.y + (point ? 0 : rootCount * 84),
        theme: rootCount % MINDMAP_THEMES.length,
      };
      setNodes((current) => [...current, next]);
      setSelectedId(id);
      setEditingId(id);
    },
    [locked, pushUndo, viewportCenter],
  );

  const addChild = useCallback(
    (parentId: string | null = selectedId) => {
      if (locked || !parentId) return;
      const parent = nodesRef.current.find((node) => node.id === parentId);
      if (!parent) return;
      setGroupIds([]);
      const root = parent.parentId === null ? parent : rootOf(nodesRef.current, parent.id);
      if (!root) return;
      pushUndo();
      const id = uid();
      const next: MindMapNode = {
        id,
        parentId: parent.id,
        rootId: root.id,
        text: t('New thought', '新想法'),
      };
      setNodes((current) => [
        ...current.map((node) =>
          node.id === parent.id ? { ...node, collapsed: false } : node,
        ),
        next,
      ]);
      setSelectedId(id);
      setEditingId(id);
    },
    [locked, pushUndo, selectedId],
  );

  const addSibling = useCallback(() => {
    if (locked) return;
    if (!selected) {
      addRoot();
      return;
    }
    if (selected.parentId === null) {
      addRoot();
    } else {
      addChild(selected.parentId);
    }
  }, [addChild, addRoot, locked, selected]);

  const moveSelectedSibling = useCallback(
    (direction: -1 | 1) => {
      if (locked || !selectedId) return;
      const current = nodesRef.current;
      const node = current.find((entry) => entry.id === selectedId);
      if (!node || node.parentId === null) return;
      const siblings = current.filter((entry) => entry.parentId === node.parentId);
      const index = siblings.findIndex((entry) => entry.id === node.id);
      const target = siblings[index + direction];
      if (!target) return;
      pushUndo();
      setNodes((list) => {
        const without = list.filter((entry) => entry.id !== node.id);
        const targetIndex = without.findIndex((entry) => entry.id === target.id);
        if (targetIndex < 0) return list;
        without.splice(direction < 0 ? targetIndex : targetIndex + 1, 0, node);
        return without;
      });
    },
    [locked, pushUndo, selectedId],
  );

  const copySelectedNode = useCallback(async () => {
    if (locked || !selectedId) return;
    const current = nodesRef.current;
    const node = current.find((entry) => entry.id === selectedId);
    if (!node) return;
    setGroupIds([]);
    setNodeMenuOpen(false);

    // A root can't be placed on the clipboard as a child. Copying a root
    // duplicates the complete root subtree in-place instead.
    if (node.parentId === null) {
      const payload = buildNodeClipboardPayload(current, node.id);
      if (!payload) return;
      const rootY = Math.max(
        0,
        ...current.filter((entry) => entry.parentId === null).map((entry) => entry.y ?? 0),
      );
      const result = materializeClipboardPayload(payload, null, node.id, {
        x: node.x ?? 0,
        y: rootY + 84,
      });
      pushUndo();
      setNodes((list) => [...list, ...result.nodes]);
      setSelectedId(result.newRootId);
      setEditingId(null);
      toast.push(t('Root duplicated.', '已复制根节点（生成副本）。'), 'success');
      return;
    }

    const payload = buildNodeClipboardPayload(current, node.id);
    if (!payload) return;
    nodeClipboardRef.current = payload;
    const copied = await writeTextToClipboard(JSON.stringify(payload, null, 2));
    toast.push(
      copied
        ? t('Node JSON copied.', '节点 JSON 已复制到剪贴板。')
        : t(
            'Could not write to the system clipboard; paste still works inside this tab.',
            '无法写入系统剪贴板，但仍可在当前页面内粘贴。',
          ),
      copied ? 'success' : 'error',
    );
  }, [locked, pushUndo, selectedId, toast]);

  const pasteNode = useCallback(async () => {
    if (locked || !selectedId) return;
    const current = nodesRef.current;
    const parent = current.find((entry) => entry.id === selectedId);
    if (!parent) return;
    const destinationRoot = rootOf(current, parent.id);
    if (!destinationRoot) return;

    let payload = nodeClipboardRef.current;
    const clipboardText = await readTextFromClipboard();
    if (clipboardText !== null && clipboardText.trim()) {
      let parsed: NodeClipboardPayload | null = null;
      try {
        parsed = parseNodeClipboard(JSON.parse(clipboardText));
      } catch {
        parsed = null;
      }
      if (!parsed) {
        toast.push(t('Clipboard does not contain a mind map node.', '剪贴板中没有有效的节点 JSON。'), 'error');
        return;
      }
      payload = parsed;
    }
    if (!payload) {
      toast.push(t('Copy a node first.', '请先复制一个节点。'), 'error');
      return;
    }

    const sourceRoot = payload.nodes.find((node) => node.id === payload.rootId);
    if (!sourceRoot || sourceRoot.parentId === null) {
      toast.push(t('Root nodes cannot be pasted as children.', '根节点不能粘贴为子节点。'), 'error');
      return;
    }

    const result = materializeClipboardPayload(payload, parent, destinationRoot.id);
    pushUndo();
    setNodes((list) => [
      ...list.map((node) =>
        node.id === parent.id ? { ...node, collapsed: false } : node,
      ),
      ...result.nodes,
    ]);
    setGroupIds([]);
    setNodeMenuOpen(false);
    setSelectedId(result.newRootId);
    setEditingId(null);
    toast.push(t('Node pasted as child.', '已粘贴为子节点。'), 'success');
  }, [locked, pushUndo, selectedId, toast]);

  const deleteSelected = useCallback(() => {
    if (locked || !selectedId) return;
    if (groupSelection.length >= 2) {
      deleteGroup();
      return;
    }
    pushUndo();
    setGroupIds([]);
    const doomed = descendantsOf(nodesRef.current, selectedId);
    setNodes((current) => current.filter((node) => !doomed.has(node.id)));
    setSelectedId(null);
    setEditingId(null);
  }, [deleteGroup, groupSelection.length, locked, pushUndo, selectedId]);

  const setRootTheme = useCallback((rootId: string, theme: number) => {
    if (locked) return;
    pushUndo();
    setNodes((current) =>
      current.map((node) => (node.id === rootId ? { ...node, theme } : node)),
    );
  }, [locked, pushUndo]);

  const startEditing = useCallback((id: string | null = selectedId) => {
    if (locked || !id) return;
    ensureNodeVisibleForEditing(id);
    pushUndo();
    setGroupIds([]);
    setSelectedId(id);
    setEditingId(id);
    setNodeMenuOpen(false);
  }, [ensureNodeVisibleForEditing, locked, pushUndo, selectedId]);

  const toggleCollapse = useCallback(
    (id: string) => {
      const target = nodesRef.current.find((node) => node.id === id);
      if (!target) return;
      pushUndo();
      const expanding = target.collapsed === true;
      const affected = descendantsOf(nodesRef.current, id);
      setNodes((current) =>
        current.map((node) => {
          if (!affected.has(node.id)) return node;
          if (expanding) return { ...node, collapsed: false };
          return node.id === id ? { ...node, collapsed: true } : node;
        }),
      );
      if (!expanding && selectedId && selectedId !== id && affected.has(selectedId)) {
        setSelectedId(null);
        setEditingId(null);
      }
    },
    [pushUndo, selectedId],
  );

  const smartCollapse = useCallback(() => {
    const current = nodesRef.current;
    const byId = new Map(current.map((node) => [node.id, node]));
    const directChildren = new Map<string, number>();
    for (const node of current) {
      if (!node.parentId) continue;
      directChildren.set(node.parentId, (directChildren.get(node.parentId) ?? 0) + 1);
    }

    // A shared child can span several branches. Its parents and every ancestor
    // of those parents must stay expanded or the shared edges disappear.
    const protectedIds = new Set<string>();
    for (const node of current) {
      if (!node.extraParentIds?.length) continue;
      for (const parentId of [node.parentId, ...node.extraParentIds]) {
        let currentId: string | null = parentId;
        while (currentId && !protectedIds.has(currentId)) {
          protectedIds.add(currentId);
          currentId = byId.get(currentId)?.parentId ?? null;
        }
      }
    }

    let changed = false;
    const next = current.map((node) => {
      if (node.parentId === null || protectedIds.has(node.id)) {
        if (node.collapsed) changed = true;
        return node.collapsed ? { ...node, collapsed: false } : node;
      }
      const count = directChildren.get(node.id) ?? 0;
      if (count >= 3 && !node.collapsed) {
        changed = true;
        return { ...node, collapsed: true };
      }
      return node;
    });
    if (!changed) return;
    pushUndo();
    setNodes(next);
    setSelectedId(null);
    setEditingId(null);
  }, [pushUndo]);

  const commitTitleRename = useCallback(() => {
    if (locked || !renamingTitle) return;
    const clean = titleDraft.trim();
    setRenamingTitle(false);
    if (!clean || clean === fileState.name) return;
    const next: MindMapFileRecord = {
      ...fileRef.current,
      name: clean,
      autoName: false,
      updatedAt: new Date().toISOString(),
      nodes: nodesRef.current,
      nodeCount: nodesRef.current.length,
      rootCount: nodesRef.current.filter((node) => node.parentId === null).length,
    };
    const saved = saveMindMapFile(next);
    if (saved) {
      fileRef.current = saved;
      setFileState(saved);
      onFileSaved(saved);
      setSaveState('saved');
    } else {
      setSaveState('error');
    }
  }, [fileState.name, locked, nodesRef, onFileSaved, renamingTitle, titleDraft]);

  const handleBack = useCallback(() => {
    persist(nodesRef.current, true);
    onBack();
  }, [onBack, persist]);

  const toggleLock = useCallback(() => {
    const nextLocked = !locked;
    if (nextLocked) {
      setGroupIds([]);
      setSelectedId(null);
      setEditingId(null);
      setThemeOpen(false);
      setSettingsOpen(false);
      setRenamingTitle(false);
    }
    setLocked(nextLocked);
    const current = fileRef.current;
    const next: MindMapFileRecord = {
      ...current,
      locked: nextLocked,
      updatedAt: new Date().toISOString(),
      nodes: nodesRef.current,
      nodeCount: nodesRef.current.length,
      rootCount: nodesRef.current.filter((node) => node.parentId === null).length,
    };
    const saved = saveMindMapFile(next);
    if (saved) {
      fileRef.current = saved;
      setFileState(saved);
      onFileSaved(saved);
      setSaveState('saved');
    } else {
      setSaveState('error');
    }
  }, [locked, onFileSaved]);

  const exportMap = useCallback(() => {
    exportMindMap({
      app: 'cantstop-mindmap',
      version: 1,
      savedAt: new Date().toISOString(),
      name: fileRef.current.name,
      appearance: appearanceRef.current,
      viewport: viewportRef.current,
      nodes: nodesRef.current,
    });
    toast.push(t('Mind map exported.', '思维导图已导出。'), 'success');
  }, [toast]);

  const exportName = () =>
    (fileRef.current.name || 'mind-map').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'mind-map';

  const exportJson = useCallback(() => {
    exportMap();
    setExportOpen(false);
  }, [exportMap]);

  const exportWebp = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const image = await renderMindMapImage(
        layout,
        appearanceRef.current,
        resolvedTheme === 'dark',
      );
      downloadBlobFile(image.blob, exportName(), image.extension);
      toast.push(t('Image exported.', '图片已导出。'), 'success');
      setExportOpen(false);
    } catch {
      toast.push(t('Image export failed.', '图片导出失败。'), 'error');
    } finally {
      setExporting(false);
    }
  }, [exporting, layout, resolvedTheme, toast]);

  const exportPdf = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const image = await renderMindMapImage(
        layout,
        appearanceRef.current,
        resolvedTheme === 'dark',
        'png',
      );
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.create();
      const embedded = await pdf.embedPng(await image.blob.arrayBuffer());
      // One page with the image's own aspect ratio, not an A4 sheet. PDF pages
      // cap out at 200 inches, so very long maps are uniformly scaled to fit
      // that single page.
      const maxPoints = 14400;
      const pointScale = Math.min(
        1,
        maxPoints / Math.max(image.width * 0.75, image.height * 0.75),
      );
      const pageWidth = image.width * 0.75 * pointScale;
      const pageHeight = image.height * 0.75 * pointScale;
      const page = pdf.addPage([pageWidth, pageHeight]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: pageWidth,
        height: pageHeight,
      });
      const bytes = await pdf.save();
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer;
      downloadBlobFile(
        new Blob([buffer], { type: 'application/pdf' }),
        exportName(),
        'pdf',
      );
      toast.push(t('Long-page PDF exported.', '长图 PDF 已导出。'), 'success');
      setExportOpen(false);
    } catch {
      toast.push(t('PDF export failed.', 'PDF 导出失败。'), 'error');
    } finally {
      setExporting(false);
    }
  }, [exporting, layout, resolvedTheme, toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (locked || viewMode !== 'canvas' || minimalZoom) return;
      const target = event.target as HTMLElement | null;
      const editingField = target?.closest(
        'input, textarea, select, [contenteditable="true"]',
      );
      if (
        !editingField &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'z' &&
        !event.shiftKey
      ) {
        event.preventDefault();
        undo();
        return;
      }
      if (
        target?.closest(
          'input, textarea, select, button, a, [contenteditable="true"]',
        )
      ) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey) {
        const key = event.key.toLowerCase();
        if (key === 'c' && selectedId) {
          event.preventDefault();
          void copySelectedNode();
          return;
        }
        if (key === 'v' && selectedId) {
          event.preventDefault();
          void pasteNode();
          return;
        }
      }
      if (event.altKey && !event.metaKey && !event.ctrlKey && selectedId) {
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          moveSelectedSibling(-1);
          return;
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          moveSelectedSibling(1);
          return;
        }
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        if (selectedId) addChild(selectedId);
        else addRoot();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        addSibling();
      } else if (event.key === 'F2') {
        event.preventDefault();
        startEditing();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        if (event.shiftKey && selectedId) deleteSelected();
      } else if (event.key === 'Escape') {
        setGroupIds([]);
        setEditingId(null);
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    addChild,
    addRoot,
    addSibling,
    copySelectedNode,
    deleteSelected,
    locked,
    moveSelectedSibling,
    pasteNode,
    selectedId,
    startEditing,
    minimalZoom,
    undo,
    viewMode,
  ]);

  useLayoutEffect(() => {
    positionFloatingMenu();
  }, [positionFloatingMenu, selectedId, editingId, locked, layout, groupIds, viewMode, nodeMenuOpen]);

  const onCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-mm-ui]') || target.closest('[data-mm-node]')) return;
    if (event.button !== 0) return;
    cancelViewportAnimation();
    setGuides({ x: null, y: null });
    setGroupIds([]);
    setSelectedId(null);
    setEditingId(null);
    setNodeMenuOpen(false);
    setThemeOpen(false);
    event.currentTarget.setPointerCapture(event.pointerId);
    panRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x: viewportRef.current.x,
      y: viewportRef.current.y,
    };
    event.currentTarget.style.cursor = 'grabbing';
  };

  const onCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    applyViewport({
      ...viewportRef.current,
      x: pan.x + event.clientX - pan.clientX,
      y: pan.y + event.clientY - pan.clientY,
    });
  };

  const endPan = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (panRef.current?.pointerId !== event.pointerId) return;
    panRef.current = null;
    event.currentTarget.style.cursor = 'grab';
  };

  const snapRootPosition = useCallback(
    (x: number, y: number, width: number, height: number, rootId: string) => {
      const threshold = 7 / viewportRef.current.z;
      const others = layout.nodes.filter(
        (entry) => entry.node.parentId === null && entry.node.id !== rootId,
      );
      if (others.length === 0) return { x, y, guideX: null as number | null, guideY: null as number | null };
      const draggedXs = [x - width / 2, x, x + width / 2];
      const draggedYs = [y - height / 2, y, y + height / 2];
      const targetXs = others.flatMap((entry) => [
        entry.x - entry.width / 2,
        entry.x,
        entry.x + entry.width / 2,
      ]);
      const targetYs = others.flatMap((entry) => [
        entry.y - entry.height / 2,
        entry.y,
        entry.y + entry.height / 2,
      ]);

      let bestX: { delta: number; target: number } | null = null;
      for (const edge of draggedXs) {
        for (const target of targetXs) {
          const delta = target - edge;
          if (Math.abs(delta) > threshold) continue;
          if (!bestX || Math.abs(delta) < Math.abs(bestX.delta)) bestX = { delta, target };
        }
      }
      let bestY: { delta: number; target: number } | null = null;
      for (const edge of draggedYs) {
        for (const target of targetYs) {
          const delta = target - edge;
          if (Math.abs(delta) > threshold) continue;
          if (!bestY || Math.abs(delta) < Math.abs(bestY.delta)) bestY = { delta, target };
        }
      }

      return {
        x: x + (bestX?.delta ?? 0),
        y: y + (bestY?.delta ?? 0),
        guideX: bestX?.target ?? null,
        guideY: bestY?.target ?? null,
      };
    },
    [layout.nodes],
  );

  const onNodePointerDown = (event: ReactPointerEvent<HTMLDivElement>, item: PositionedNode) => {
    if (event.button !== 0 || locked) return;
    if (event.metaKey || event.ctrlKey) return;
    setGroupIds([]);
    setGuides({ x: null, y: null });
    setSelectedId(null);
    if (item.depth === 0 || editingId === item.node.id) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    suppressClickRef.current = false;
    dragRef.current = {
      pointerId: event.pointerId,
      id: item.node.id,
      clientX: event.clientX,
      clientY: event.clientY,
      x: item.node.x ?? 0,
      y: item.node.y ?? 0,
      width: item.width,
      height: item.height,
      moved: false,
      raf: 0,
      pending: null,
    };
  };

  const onNodePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.clientX) / viewportRef.current.z;
    const dy = (event.clientY - drag.clientY) / viewportRef.current.z;
    if (!drag.moved && Math.hypot(dx, dy) > 3) {
      drag.moved = true;
      pushUndo();
    }
    if (!drag.moved) return;
    const snapped = snapRootPosition(
      drag.x + dx,
      drag.y + dy,
      drag.width,
      drag.height,
      drag.id,
    );
    const next = { x: snapped.x, y: snapped.y };
    setGuides({ x: snapped.guideX, y: snapped.guideY });
    drag.pending = next;
    if (drag.raf) return;
    drag.raf = window.requestAnimationFrame(() => {
      const current = dragRef.current;
      if (!current?.pending) return;
      const point = current.pending;
      setNodes((list) =>
        list.map((node) =>
          node.id === current.id ? { ...node, x: point.x, y: point.y } : node,
        ),
      );
      current.raf = 0;
      current.pending = null;
    });
  };

  const onNodePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.raf) {
      window.cancelAnimationFrame(drag.raf);
      drag.raf = 0;
    }
    if (drag.pending) {
      const point = drag.pending;
      setNodes((list) =>
        list.map((node) => (node.id === drag.id ? { ...node, x: point.x, y: point.y } : node)),
      );
    }
    suppressClickRef.current = drag.moved;
    if (drag.moved) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    dragRef.current = null;
    setGuides({ x: null, y: null });
  };

  const saveLabel = saveState === 'error' ? t('Storage unavailable', '本地存储不可用') : '';

  return (
    <div
      ref={shellRef}
      className={cn(
        'mindmap-root fixed inset-0 z-0 touch-none overflow-hidden font-sans text-[rgb(var(--mm-ink))] outline-none [text-rendering:geometricPrecision]',
        IS_SAFARI && 'mm-safari',
      )}
      style={{
        backgroundColor: canvasBackgroundColor(appearance.background, resolvedTheme === 'dark'),
        colorScheme: resolvedTheme,
      }}
      onPointerDown={onCanvasPointerDown}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={endPan}
      onPointerCancel={endPan}
      onClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('[data-mm-ui]') || target.closest('[data-mm-node]')) return;
        if (event.detail === 3) fitToNodes(nodesRef.current);
      }}
      onContextMenu={(event) => {
        if (viewMode !== 'canvas') return;
        const target = event.target as HTMLElement | null;
        // Let the native spell-check/edit menu work while a node is being edited.
        if (target?.closest('textarea, input, [contenteditable="true"]')) return;
        event.preventDefault();
        if (target?.closest('[data-mm-ui]') || target?.closest('[data-mm-node]')) return;
        const shell = shellRef.current;
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        const viewport = viewportRef.current;
        const worldX = (event.clientX - rect.left - viewport.x) / viewport.z;
        const worldY = (event.clientY - rect.top - viewport.y) / viewport.z;
        cancelViewportAnimation();
        animateViewport({
          z: viewport.z,
          x: shell.clientWidth / 2 - worldX * viewport.z,
          y: shell.clientHeight / 2 - worldY * viewport.z,
        });
        setGroupIds([]);
        setSelectedId(null);
        setEditingId(null);
        setNodeMenuOpen(false);
      }}
    >
      <div className="mm-ambient pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-40 -top-40 size-[560px] rounded-full bg-[radial-gradient(circle,rgba(64,143,129,0.11),transparent_68%)] blur-3xl" />
        <div className="absolute -bottom-56 right-[-10%] size-[680px] rounded-full bg-[radial-gradient(circle,rgba(187,139,83,0.09),transparent_68%)] blur-3xl" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.18),rgba(255,255,255,0))]" />
      </div>


      <div
        ref={worldRef}
        className="mm-world absolute left-0 top-0 origin-top-left"
        style={{ transform: 'translate(0, 0) scale(1)' }}
      >
        <div
          ref={zoomLayerRef}
          className="absolute left-0 top-0 origin-top-left"
          style={{ zoom: 1 }}
        >
        <CanvasPattern pattern={appearance.pattern} dark={resolvedTheme === 'dark'} />

        <svg
          className="pointer-events-none absolute left-0 top-0 overflow-visible"
          width="1"
          height="1"
          aria-hidden="true"
        >
          {layout.edges.map((edge) => {
            const hue = themeHue(edge.theme);
            return (
              <g key={edge.key}>
                <path
                  d={edge.path}
                  fill="none"
                  stroke={`hsl(${hue} 55% 60% / 0.28)`}
                  strokeWidth={6.4}
                  strokeLinecap="round"
                />
                <path
                  d={edge.path}
                  fill="none"
                  stroke={`hsl(${hue} 62% 72% / 0.54)`}
                  strokeWidth={2.3}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </svg>

        {layout.nodes.map((item) => (
          <NodeCard
            key={item.node.id}
            item={item}
            selected={selectedId === item.node.id || groupIds.includes(item.node.id)}
            editing={viewMode === 'canvas' && editingId === item.node.id}
            onSelect={(id, additive) => {
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              if (locked) {
                const positioned = layout.nodes.find((entry) => entry.node.id === id);
                const shell = shellRef.current;
                if (!positioned || !shell) return;
                const zoom = viewportRef.current.z;
                cancelViewportAnimation();
                animateViewport({
                  z: zoom,
                  x: shell.clientWidth / 2 - positioned.x * zoom,
                  y: shell.clientHeight / 2 - positioned.y * zoom,
                });
                setGroupIds([]);
                setSelectedId(id);
                setNodeMenuOpen(true);
                return;
              }
              selectNode(id, additive);
              setNodeMenuOpen(true);
            }}
            onEdit={(id) => {
              if (locked || suppressClickRef.current) return;
              ensureNodeVisibleForEditing(id);
              setGroupIds([]);
              setSelectedId(id);
              setEditingId(id);
            }}
            onTextChange={updateNodeText}
            onCommitEdit={finishEditing}
            onPointerDown={onNodePointerDown}
            onPointerMove={onNodePointerMove}
            onPointerUp={onNodePointerUp}
            descendantCount={childCounts.get(item.node.id) ?? 0}
            fontFamily={canvasFontFamily(appearance.font)}
            locked={locked}
            minimalZoom={minimalZoom}
            onFocus={focusNode}
            onToggleCollapse={toggleCollapse}
            onUndo={undo}
          />
        ))}

        {guides.x !== null || guides.y !== null ? (
          <svg
            className="pointer-events-none absolute left-0 top-0 z-20 overflow-visible"
            width="1"
            height="1"
            aria-hidden="true"
          >
            {guides.x !== null ? (
              <line
                x1={guides.x}
                x2={guides.x}
                y1={layout.bounds.minY - 120}
                y2={layout.bounds.maxY + 120}
                stroke="hsl(215 78% 56% / 0.72)"
                strokeWidth={1}
                strokeDasharray="4 5"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
            {guides.y !== null ? (
              <line
                x1={layout.bounds.minX - 120}
                x2={layout.bounds.maxX + 120}
                y1={guides.y}
                y2={guides.y}
                stroke="hsl(215 78% 56% / 0.72)"
                strokeWidth={1}
                strokeDasharray="4 5"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
        ) : null}
        </div>
      </div>

      <div
        data-mm-ui
        className="mm-safe-top pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3 sm:p-5"
      >
        <div className="pointer-events-auto relative">
          <div className={cn(GLASS, 'flex items-center gap-2 rounded-2xl p-1.5 pr-3')}>
            <button
              type="button"
              onClick={handleBack}
            aria-label={t('Back to files', '返回文件列表')}
            title={t('Back to files', '返回文件列表')}
            className="flex size-9 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <ArrowLeftIcon size={16} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {renamingTitle ? (
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.target.value)}
                  onBlur={commitTitleRename}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'Enter') commitTitleRename();
                    if (event.key === 'Escape') setRenamingTitle(false);
                  }}
                  maxLength={80}
                  aria-label={t('Rename file', '重命名文件')}
                  className="w-[150px] rounded-md border border-[rgb(var(--mm-glass-border)/0.15)] bg-[rgb(var(--mm-glass-bg)/0.75)] px-1.5 py-0.5 text-[13px] font-semibold outline-none sm:w-[240px]"
                />
              ) : (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    if (locked) return;
                    setTitleDraft(fileState.name);
                    setRenamingTitle(true);
                  }}
                  title={t('Click to rename', '点击重命名')}
                  aria-label={t(`Rename ${fileState.name}`, `重命名 ${fileState.name}`)}
                  className="max-w-[190px] select-none truncate rounded-md px-1 py-0.5 text-left text-[13px] font-semibold tracking-[-0.01em] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] disabled:pointer-events-none disabled:opacity-60 sm:max-w-[280px]"
                >
                  {fileState.name}
                </button>
              )}
            </div>
          </div>
          {saveState === 'error' ? (
            <span className="ml-1 whitespace-nowrap text-[9px] font-medium text-red-600">
              {t('Storage unavailable', '本地存储不可用')}
            </span>
          ) : null}
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
          <button
            type="button"
            data-mm-export
            onClick={() => {
              setExportOpen((current) => !current);
              setSettingsOpen(false);
              setThemeOpen(false);
            }}
            aria-expanded={exportOpen}
            aria-haspopup="menu"
            title={t('Export', '导出')}
            aria-label={t('Export', '导出')}
            className="flex size-8 items-center justify-center rounded-xl text-[rgb(var(--mm-ink)/0.65)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <DownloadIcon size={16} />
          </button>
          <button
            type="button"
            onClick={toggleLock}
            aria-pressed={locked}
            title={locked ? t('Unlock editing', '解锁编辑') : t('Lock editing', '锁定编辑')}
            aria-label={locked ? t('Unlock editing', '解锁编辑') : t('Lock editing', '锁定编辑')}
            className={cn(
              'flex size-8 items-center justify-center rounded-xl transition-colors',
              locked
                ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
            )}
          >
            {locked ? <LockIcon size={16} /> : <UnlockIcon size={16} />}
          </button>
          <button
            type="button"
            data-mm-settings
            onClick={() => {
              setSettingsOpen((current) => !current);
              setThemeOpen(false);
              setExportOpen(false);
            }}
            aria-expanded={settingsOpen}
            aria-haspopup="dialog"
            aria-label={t('Canvas settings and file info', '画布设置与文件信息')}
            title={t('Canvas settings and file info', '画布设置与文件信息')}
            className={cn(
              'flex size-8 items-center justify-center rounded-xl transition-colors',
              settingsOpen
                ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
            )}
          >
            <MoreIcon />
            </button>
            <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
            <MindMapThemeToggle theme={theme} onChange={onThemeChange} />
            <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
            <button
              type="button"
              onClick={toggleViewMode}
              aria-pressed={viewMode === 'outline'}
              aria-label={
                viewMode === 'canvas'
                  ? t('Switch to outline view', '切换到大纲视图')
                  : t('Switch to canvas view', '切换到画布视图')
              }
              title={
                viewMode === 'canvas'
                  ? t('Outline view', '大纲视图')
                  : t('Canvas view', '画布视图')
              }
              className={cn(
                'flex size-8 items-center justify-center rounded-xl transition-colors',
                viewMode === 'outline'
                  ? 'bg-[rgb(var(--mm-hover)/0.09)] text-[rgb(var(--mm-ink-strong))]'
                  : 'text-[rgb(var(--mm-ink)/0.65)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]',
              )}
            >
              {viewMode === 'canvas' ? <OutlineViewIcon size={16} /> : <CanvasViewIcon size={16} />}
            </button>
          </div>

          {exportOpen ? (
            <div
              data-mm-export
              role="menu"
              aria-label={t('Export', '导出')}
              className={cn(
                GLASS,
                'pointer-events-auto absolute left-0 top-full z-40 mt-2 w-[192px] rounded-2xl p-1.5 text-[10px]',
              )}
            >
              {[
                [t('Download JSON', '下载为 JSON'), exportJson],
                [t('Export image', '导出为图片'), exportWebp],
                [t('Export long PDF', '导出长图 PDF'), exportPdf],
              ].map(([label, action]) => (
                <button
                  key={String(label)}
                  type="button"
                  role="menuitem"
                  disabled={exporting}
                  onClick={action as () => void}
                  className="flex h-8 w-full items-center rounded-lg px-2.5 text-left text-[rgb(var(--mm-ink)/0.68)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))] disabled:pointer-events-none disabled:opacity-40"
                >
                  {label as string}
                </button>
              ))}
              {exporting ? (
                <p className="px-2.5 pb-1 pt-1 text-[9px] text-[rgb(var(--mm-ink)/0.4)]">
                  {t('Exporting…', '导出中…')}
                </p>
              ) : null}
            </div>
          ) : null}

          {settingsOpen ? (
            <div
              data-mm-settings
              role="dialog"
              aria-label={t('Canvas settings and file info', '画布设置与文件信息')}
              className="mm-glass pointer-events-auto absolute left-0 top-full z-40 mt-2 max-h-[calc(100dvh-96px)] w-[min(88vw,320px)] overflow-y-auto rounded-2xl border border-[rgb(var(--mm-glass-border)/var(--mm-glass-border-alpha))] bg-[rgb(var(--mm-glass-bg)/var(--mm-glass-alpha))] p-4 shadow-[0_24px_70px_rgba(24,27,22,0.18)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold">{t('File info', '文件信息')}</p>
                  <p className="mt-0.5 truncate text-[9px] text-[rgb(var(--mm-ink)/0.45)]">{fileState.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label={t('Close', '关闭')}
                  className="flex size-6 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.45)] hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
                >
                  ×
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[9px]">
                {[
                  [t('Nodes', '节点'), String(nodes.length)],
                  [t('Roots', '根节点'), String(nodes.filter((node) => node.parentId === null).length)],
                  [t('Created', '创建'), formatFileDate(fileState.createdAt)],
                  [t('Updated', '更新'), formatFileDate(fileState.updatedAt)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-[rgb(var(--mm-hover)/0.035)] px-2 py-1.5">
                    <p className="text-[8px] uppercase tracking-[0.1em] text-[rgb(var(--mm-ink)/0.38)]">{label}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-[rgb(var(--mm-ink)/0.75)]">{value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <p className="text-[9px] font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Canvas color', '画布颜色')}</p>
                <div className="mt-2 flex items-center gap-2">
                  {CANVAS_BACKGROUNDS.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() =>
                        setAppearance((current) => ({ ...current, background: entry.id }))
                      }
                      disabled={locked}
                      aria-label={t(`Use ${entry.name[0]} canvas`, `使用${entry.name[1]}画布`)}
                      aria-pressed={appearance.background === entry.id}
                      title={t(entry.name[0], entry.name[1])}
                      className={cn(
                        'size-6 rounded-full border transition-transform hover:scale-110',
                        appearance.background === entry.id
                          ? 'border-[rgb(var(--mm-ink)/0.6)]/80 ring-2 ring-black/10'
                          : 'border-[rgb(var(--mm-glass-border)/0.15)]',
                        locked && 'pointer-events-none opacity-40',
                      )}
                      style={{ backgroundColor: entry.color }}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="text-[9px] font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Pattern', '纹理')}</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {CANVAS_PATTERNS.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() =>
                        setAppearance((current) => ({ ...current, pattern: entry.id }))
                      }
                      disabled={locked}
                      aria-pressed={appearance.pattern === entry.id}
                      className={cn(
                        'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[9px] transition-colors',
                        appearance.pattern === entry.id
                          ? 'border-[rgb(var(--mm-ink)/0.6)]/60 bg-[rgb(var(--mm-hover)/0.05)]'
                          : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                        locked && 'pointer-events-none opacity-40',
                      )}
                    >
                      <span
                        className="h-5 w-5 shrink-0 rounded border border-[rgb(var(--mm-glass-border)/0.10)] bg-[rgb(var(--mm-glass-bg)/0.70)]"
                        style={patternPreview(entry.id)}
                        aria-hidden="true"
                      />
                      <span>{t(entry.name[0], entry.name[1])}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="text-[9px] font-medium text-[rgb(var(--mm-ink)/0.58)]">{t('Font', '字体')}</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {MINDMAP_FONTS.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() =>
                        setAppearance((current) => ({ ...current, font: entry.id }))
                      }
                      disabled={locked}
                      aria-pressed={appearance.font === entry.id}
                      title={t(entry.name[0], entry.name[1])}
                      className={cn(
                        'flex flex-col items-start gap-1 rounded-lg border px-2 py-1.5 transition-colors',
                        appearance.font === entry.id
                          ? 'border-[rgb(var(--mm-ink)/0.6)]/60 bg-[rgb(var(--mm-hover)/0.05)]'
                          : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                        locked && 'pointer-events-none opacity-40',
                      )}
                    >
                      <span
                        className="text-[13px] leading-none text-[rgb(var(--mm-ink)/0.80)]"
                        style={{ fontFamily: entry.family }}
                      >
                        Aa 文
                      </span>
                      <span
                        className="text-[8px] text-[rgb(var(--mm-ink)/0.50)]"
                        style={{ fontFamily: entry.family }}
                      >
                        {t(entry.name[0], entry.name[1])}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <p className="text-[9px] font-medium text-[rgb(var(--mm-ink)/0.58)]">
                  {t('Zoom rendering', '缩放方式')}
                </p>
                <div
                  role="radiogroup"
                  aria-label={t('Zoom rendering', '缩放方式')}
                  className="mt-2 grid grid-cols-2 gap-1.5"
                >
                  {[
                    {
                      id: 'transform' as const,
                      label: 'Transform',
                      note: t('Performance first', '性能优先'),
                    },
                    {
                      id: 'css-zoom' as const,
                      label: 'CSS Zoom',
                      note: t('Clarity first', '清晰优先'),
                    },
                  ].map((option) => {
                    const active = zoomMode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setZoomMode(option.id)}
                        className={cn(
                          'flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors',
                          active
                            ? 'border-[rgb(var(--mm-ink)/0.55)] bg-[rgb(var(--mm-hover)/0.06)]'
                            : 'border-[rgb(var(--mm-glass-border)/0.10)] hover:bg-[rgb(var(--mm-hover)/0.04)]',
                        )}
                      >
                        <span className="text-[9px] font-semibold text-[rgb(var(--mm-ink)/0.78)]">
                          {option.label}
                        </span>
                        <span className="mt-0.5 text-[8px] text-[rgb(var(--mm-ink)/0.42)]">
                          {option.note}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="mt-3 text-[8px] leading-relaxed text-[rgb(var(--mm-ink)/0.36)]">
                {t(
                  'Browser page zoom can be reset with Cmd/Ctrl + 0.',
                  '浏览器页面被放大后，可按 ⌘/Ctrl + 0 重置页面缩放。',
                )}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      {viewMode === 'outline' ? (
        <MindMapOutline
          nodes={nodes}
          locked={locked}
          selectedId={selectedId}
          editingId={editingId}
          fontFamily={canvasFontFamily(appearance.font)}
          onSelect={(id) => {
            setNodeMenuOpen(false);
            if (locked) {
              setGroupIds([]);
              setSelectedId(id);
              return;
            }
            selectNode(id, false);
          }}
          onStartEdit={(id) => startEditing(id)}
          onTextChange={updateNodeText}
          onFinishEdit={finishEditing}
          onToggleCollapse={toggleCollapse}
          onAddRoot={() => addRoot()}
          onAddChild={(id) => addChild(id)}
        />
      ) : null}

      {viewMode === 'canvas' && !minimalZoom && nodeMenuOpen && selectedNode && !editingId && !locked ? (
        <div
          ref={floatingMenuRef}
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
              onClick={addSharedChildren}
            />
            <NodeMenuButton
              icon={<TrashIcon size={17} />}
              label={t('Delete', '删除')}
              shortcut="⇧⌫"
              onClick={deleteGroup}
              danger
            />
          </div>
          <div style={{ display: isGroupSelection ? 'none' : 'contents' }}>
          <NodeMenuButton
            icon={<ChildIcon />}
            label={t('Child', '子节点')}
            shortcut="Tab"
            onClick={() => addChild()}
          />
          <NodeMenuButton
            icon={<SiblingIcon />}
            label={t('Sibling', '同级')}
            shortcut="Enter"
            onClick={addSibling}
            disabled={selected?.parentId === null}
          />
          <span
            className="h-px w-full shrink-0 bg-[rgb(var(--mm-hover)/0.12)]"
            aria-hidden="true"
          />
          <NodeMenuButton
            icon={<MoveUpIcon />}
            label={t('Move up', '上移')}
            shortcut="Alt+↑"
            onClick={() => moveSelectedSibling(-1)}
            disabled={locked || !canMoveSiblingUp}
          />
          <NodeMenuButton
            icon={<MoveDownIcon />}
            label={t('Move down', '下移')}
            shortcut="Alt+↓"
            onClick={() => moveSelectedSibling(1)}
            disabled={locked || !canMoveSiblingDown}
          />
          <NodeMenuButton
            icon={<CopyIcon size={17} />}
            label={selected?.parentId === null ? t('Copy root', '复制根') : t('Copy', '复制')}
            shortcut={COPY_SHORTCUT}
            onClick={copySelectedNode}
          />
          <NodeMenuButton
            icon={<PasteIcon size={17} />}
            label={t('Paste', '粘贴')}
            shortcut={PASTE_SHORTCUT}
            onClick={pasteNode}
            disabled={!selected}
          />
          <span
            className="h-px w-full shrink-0 bg-[rgb(var(--mm-hover)/0.12)]"
            aria-hidden="true"
          />
          <NodeMenuButton
            icon={<TrashIcon size={17} />}
            label={t('Delete', '删除')}
            shortcut="⇧⌫"
            onClick={deleteSelected}
            danger
          />
          </div>
        </div>
      ) : null}

      <div
        data-mm-ui
        className={cn(
          'mm-safe-bottom pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-end sm:justify-between sm:p-5',
          viewMode === 'outline' && 'hidden',
        )}
      >
        <div className={cn(GLASS, 'pointer-events-auto relative flex w-fit max-w-full items-center gap-1 rounded-2xl p-1.5')}>
          <ToolButton
            icon={<PlusIcon size={14} />}
            label={t('Root', '根节点')}
            onClick={() => addRoot()}
            disabled={locked}
          />
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
          <button
            type="button"
            data-mm-theme
            onClick={() => setThemeOpen((current) => !current)}
            disabled={!selectedRoot || locked}
            aria-expanded={themeOpen}
            aria-haspopup="dialog"
            aria-label={t('Root color theme', '根节点颜色主题')}
            title={t('Root color theme', '根节点颜色主题')}
            className={cn(GLASS_BUTTON, 'relative')}
          >
            <span
              className="size-3 rounded-full border border-[rgb(var(--mm-glass-border)/0.20)]"
              style={{
                backgroundColor: selectedRoot
                  ? `hsl(${themeHue(selectedRoot.theme ?? 0)} 56% 48%)`
                  : 'transparent',
              }}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{t('Theme', '主题')}</span>
          </button>

          {themeOpen && selectedRoot ? (
            <div
              data-mm-theme
              role="dialog"
              aria-label={t('Root color theme', '根节点颜色主题')}
              className={cn(
                GLASS,
                'absolute bottom-full left-0 mb-2 flex w-max max-w-[calc(100vw-24px)] items-center gap-1.5 overflow-x-auto rounded-2xl px-3 py-2.5',
              )}
            >
              <span className="mr-1 whitespace-nowrap text-[9px] text-[rgb(var(--mm-ink)/0.50)]">
                {t('Theme', '主题')}
              </span>
              {MINDMAP_THEMES.map((theme, index) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    setRootTheme(selectedRoot.id, index);
                    setThemeOpen(false);
                  }}
                  aria-label={t(`Use ${theme.name[0]} theme`, `使用${theme.name[1]}主题`)}
                  aria-pressed={selectedRoot.theme === index}
                  title={themeLabel(index)}
                  className={cn(
                    'size-5 rounded-full border transition-transform hover:scale-110',
                    selectedRoot.theme === index
                      ? 'border-[rgb(var(--mm-ink)/0.6)]/80 ring-2 ring-black/10'
                      : 'border-[rgb(var(--mm-glass-border)/0.15)]',
                  )}
                  style={{ backgroundColor: `hsl(${theme.hue} 56% 48%)` }}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div className={cn(GLASS, 'pointer-events-auto flex w-fit shrink-0 items-center gap-0.5 self-end rounded-2xl p-1.5 sm:self-auto')}>
          <button
            type="button"
            onClick={() => {
              const shell = shellRef.current;
              if (!shell) return;
              const rect = shell.getBoundingClientRect();
              zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 0.84);
            }}
            aria-label={t('Zoom out', '缩小')}
            title={t('Zoom out', '缩小')}
            className="flex size-7 items-center justify-center rounded-lg text-[14px] text-[rgb(var(--mm-ink)/0.60)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            −
          </button>
          <span
            ref={zoomLabelRef}
            className="w-10 text-center font-mono text-[9px] text-[rgb(var(--mm-ink)/0.55)]"
          >
            100%
          </span>
          <button
            type="button"
            onClick={() => {
              const shell = shellRef.current;
              if (!shell) return;
              const rect = shell.getBoundingClientRect();
              zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, 1.18);
            }}
            aria-label={t('Zoom in', '放大')}
            title={t('Zoom in', '放大')}
            className="flex size-7 items-center justify-center rounded-lg text-[14px] text-[rgb(var(--mm-ink)/0.60)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            +
          </button>
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => fitToNodes(nodesRef.current)}
            aria-label={t('Fit to content', '适应内容')}
            title={t('Fit to content', '适应内容')}
            className="flex size-7 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.55)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <FitViewIcon size={16} />
          </button>
          <span className="mx-0.5 h-5 w-px bg-[rgb(var(--mm-hover)/0.10)]" aria-hidden="true" />
          <button
            type="button"
            onClick={smartCollapse}
            aria-label={t('Smart collapse (3+ children)', '智能折叠（3 个以上子节点）')}
            title={t(
              'Collapse non-root nodes with 3 or more direct children',
              '折叠除根节点外、直接子节点不少于 3 个的节点',
            )}
            className="flex size-7 items-center justify-center rounded-lg text-[rgb(var(--mm-ink)/0.55)] transition-colors hover:bg-[rgb(var(--mm-hover)/0.06)] hover:text-[rgb(var(--mm-ink-strong))]"
          >
            <SmartFoldIcon size={16} />
          </button>
        </div>
      </div>

      {viewMode === 'canvas' && layout.nodes.length === 0 ? (
        <div
          data-mm-ui
          className={cn(
            GLASS,
            'pointer-events-auto absolute left-1/2 top-1/2 z-20 w-[min(88vw,340px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl p-6 text-center',
          )}
        >
          <p className="text-[13px] font-medium">{t('An empty canvas.', '空白画布。')}</p>
          <p className="mt-1 text-[10px] leading-relaxed text-[rgb(var(--mm-ink)/0.50)]">
            {t(
              'Start with a root idea; branches grow automatically.',
              '从一个根节点开始，分支会自动生长。',
            )}
          </p>
          <button
            type="button"
            onClick={() => addRoot()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[rgb(var(--mm-ink-strong))] px-3 py-2 text-[10px] font-semibold text-[rgb(var(--mm-glass-bg))]"
          >
            <PlusIcon size={13} />
            {t('Create root', '创建根节点')}
          </button>
        </div>
      ) : null}

      <div className="sr-only" aria-live="polite">
        {saveLabel}
      </div>
    </div>
  );
}

export function MindMapStudio() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [files, setFiles] = useState<MindMapFileSummary[]>(() => listMindMapFiles());

  // The canvas implements its own zoom. Prevent the browser from zooming the
  // whole page (keyboard, trackpad pinch, Safari gesture events) underneath it.
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    const previousViewport = meta?.getAttribute('content') ?? null;
    meta?.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
    );

    const prevent = (event: Event) => {
      event.preventDefault();
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        ['+', '=', '-', '_'].includes(event.key)
      ) {
        event.preventDefault();
      }
    };

    window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('gesturestart', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('gesturechange', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('gestureend', prevent, {
      capture: true,
      passive: false,
    });
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('wheel', onWheel, { capture: true });
      window.removeEventListener('gesturestart', prevent, { capture: true });
      window.removeEventListener('gesturechange', prevent, { capture: true });
      window.removeEventListener('gestureend', prevent, { capture: true });
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      if (previousViewport === null) meta?.removeAttribute('content');
      else meta?.setAttribute('content', previousViewport);
    };
  }, []);
  const [activeFile, setActiveFile] = useState<MindMapFileRecord | null>(null);
  const [editRootOnOpen, setEditRootOnOpen] = useState(false);

  const refreshFiles = useCallback(() => {
    setFiles(listMindMapFiles());
  }, []);

  const handleFileSaved = useCallback((record: MindMapFileRecord) => {
    const summary: MindMapFileSummary = {
      id: record.id,
      name: record.name,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      nodeCount: record.nodeCount,
      rootCount: record.rootCount,
      autoName: record.autoName,
      locked: record.locked,
    };
    setFiles((current) =>
      [...current.filter((entry) => entry.id !== summary.id), summary].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
    );
  }, []);

  const openFile = useCallback((id: string) => {
    const record = loadMindMapFile(id);
    if (!record) return;
    setActiveFile(record);
    setEditRootOnOpen(false);
  }, []);

  const createFile = useCallback(() => {
    const record = createMindMapFile();
    refreshFiles();
    setActiveFile(record);
    setEditRootOnOpen(true);
  }, [refreshFiles]);

  const backToFiles = useCallback(() => {
    setActiveFile(null);
    setEditRootOnOpen(false);
    refreshFiles();
  }, [refreshFiles]);

  if (activeFile) {
    return (
      <MindMapEditor
        key={activeFile.id}
        file={activeFile}
        initialRootEdit={editRootOnOpen}
        onBack={backToFiles}
        onFileSaved={handleFileSaved}
        theme={theme}
        resolvedTheme={resolvedTheme}
        onThemeChange={setTheme}
      />
    );
  }

  return (
    <MindMapOverview
      files={files}
      onCreate={createFile}
      onOpen={openFile}
      onRefresh={refreshFiles}
      theme={theme}
      onThemeChange={setTheme}
    />
  );
}
