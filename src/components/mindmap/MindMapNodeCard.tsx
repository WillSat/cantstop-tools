import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from 'react';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';
import { splitNodeTextLines, type PositionedNode } from '../../lib/mindmap';
import { MINDMAP_SHARED_HUE } from '../../lib/mindmapPage';
import { ArrowRightIcon } from '../icons';
import { InlineLatex } from './InlineLatex';

function rootVisual(hue: number): CSSProperties {
  return {
    background: `hsl(${hue} 44% 42%)`,
    color: '#fffdf5',
    boxShadow: `0 32px 76px hsl(${hue} 24% 16% / 0.2)`,
  };
}

function childVisual(hue: number, depth: number, dark: boolean): CSSProperties {
  const step = Math.min(3, Math.max(0, depth - 1));
  if (dark) {
    return {
      background: `hsl(${hue} 30% ${20 + step * 2}%)`,
      border: `2px solid hsl(${hue} 40% 60% / 0.30)`,
      color: `hsl(${hue} 35% 88%)`,
      boxShadow: '0 20px 48px rgba(0, 0, 0, 0.32)',
    };
  }
  return {
    background: `hsl(${hue} 34% ${85 + step * 3}%)`,
    border: `2px solid hsl(${hue} 30% 32% / 0.24)`,
    color: `hsl(${hue} 30% 18%)`,
    boxShadow: '0 20px 48px rgba(24, 27, 22, 0.1)',
  };
}

function sharedNodeVisual(depth: number, dark: boolean): CSSProperties {
  const step = Math.min(3, Math.max(0, depth - 1));
  if (dark) {
    return {
      background: `hsl(${MINDMAP_SHARED_HUE} 24% ${24 - step * 2}%)`,
      border: `2px solid hsl(${MINDMAP_SHARED_HUE} 45% 65% / 0.38)`,
      color: `hsl(${MINDMAP_SHARED_HUE} 50% 88%)`,
      boxShadow: '0 20px 48px rgba(0, 0, 0, 0.32)',
    };
  }
  return {
    background: `hsl(${MINDMAP_SHARED_HUE} 34% ${87 - step * 2}%)`,
    border: `2px solid hsl(${MINDMAP_SHARED_HUE} 34% 38% / 0.28)`,
    color: `hsl(${MINDMAP_SHARED_HUE} 34% 20%)`,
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
  fontFamily: string;
  dark: boolean;
  locked: boolean;
  minimalZoom: boolean;
  onFocus: (id: string) => void;
  onEnterPage: (id: string) => void;
  onUndo: () => void;
}

export function NodeCard({
  item,
  selected,
  editing,
  onSelect,
  onEdit,
  onTextChange,
  onCommitEdit,
  fontFamily,
  dark,
  locked,
  minimalZoom,
  onFocus,
  onEnterPage,
  onUndo,
}: NodeCardProps) {
  const root = item.depth === 0;
  const shared = item.tone === 'shared';
  const highlighted = !root && item.node.highlighted === true;
  const baseVisual = root
    ? rootVisual(item.hue)
    : shared
      ? sharedNodeVisual(item.depth, dark)
      : childVisual(item.hue, item.depth, dark);
  const visual: CSSProperties = highlighted
    ? {
        ...baseVisual,
        background: 'rgb(var(--mm-highlight-bg))',
        border: '2px solid rgb(var(--mm-highlight-border) / 0.78)',
        color: 'rgb(var(--mm-highlight-ink))',
      }
    : baseVisual;
  const surfaceColor = String(visual.background ?? '');
  const multiline = item.multiline;
  const displayLines = splitNodeTextLines(item.node.text);
  const hue = highlighted ? 43 : shared ? MINDMAP_SHARED_HUE : item.hue;
  const canEnter = item.entry === true && !shared;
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
  }, [editing, fontFamily, item.height, item.node.text, item.width, multiline, updateScrollThumb]);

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
      if (target instanceof Node && textareaRef.current?.contains(target)) {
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
    ...(item.pageFocus
      ? {
          outline: `2px solid hsl(${hue} 38% 46% / 0.30)`,
          outlineOffset: 5,
        }
      : null),
    ...(selected
      ? {
          outline: `4px solid hsl(${hue} 60% 52% / 0.85)`,
          outlineOffset: 6,
        }
      : null),
    ...(item.pageRole === 'path' ? { opacity: 0.82 } : null),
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
      data-mm-node-id={item.node.id}
      data-mm-root={root ? 'true' : undefined}
      className={cn('absolute select-none rounded-[32px]', 'cursor-default')}
      style={style}
      onPointerDown={(event) => event.stopPropagation()}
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
      {canEnter ? (
        <button
          type="button"
          aria-label={t('Enter this branch', '进入此分支')}
          title={t('Enter branch page', '进入分支页面')}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onEnterPage(item.node.id);
          }}
          className={cn(
            '-right-9 absolute top-1/2 z-20 flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-[filter]',
            dark ? 'hover:brightness-125' : 'hover:brightness-95',
          )}
          style={{
            backgroundColor: highlighted
              ? 'rgb(var(--mm-highlight-bg))'
              : dark
                ? `hsl(${hue} 30% 31%)`
                : surfaceColor,
            border: highlighted
              ? '1.5px solid rgb(var(--mm-highlight-border) / 0.55)'
              : dark
                ? `1.5px solid hsl(${hue} 48% 68% / 0.42)`
                : '1.5px solid rgb(var(--mm-glass-border) / 0.12)',
            color: highlighted
              ? 'rgb(var(--mm-highlight-ink))'
              : dark
                ? `hsl(${hue} 45% 94%)`
                : `hsl(${hue} 30% 18%)`,
            boxShadow: dark
              ? `0 8px 20px hsl(${hue} 30% 4% / 0.45)`
              : '0 6px 20px rgba(24, 27, 22, 0.16)',
          }}
        >
          <ArrowRightIcon size={16} strokeWidth={2} />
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
              : item.compact
                ? 'px-4 pb-5 pt-4'
                : 'px-8 pb-5 pt-4'
            : multiline
              ? 'p-4'
              : item.compact
                ? 'px-4 py-4'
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
                className="block h-full min-h-0 w-full min-w-0 select-text resize-none overflow-y-auto bg-transparent p-0 caret-current outline-none placeholder:text-current/40 [scrollbar-width:thin]"
                style={nodeTextStyle(item.depth, fontFamily)}
              />
            ) : item.node.text.trim() ? (
              <div
                className={cn('w-full', multiline ? 'text-left' : 'text-center')}
                style={nodeTextStyle(item.depth, fontFamily)}
              >
                {displayLines.map((line, index) => (
                  <Fragment key={index}>
                    {index > 0 ? (
                      <div
                        className="my-[6px] h-0.5 w-full"
                        style={{
                          backgroundColor: root
                            ? 'hsl(0 0% 100% / 0.22)'
                            : dark
                              ? `hsl(${hue} 45% 82% / 0.16)`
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
