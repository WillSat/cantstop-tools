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
import { BRANCH_BUTTON_WIDTH, splitNodeTextLines, type PositionedNode } from '../../lib/mindmap';
import { nodeVisual } from '../../lib/mindmapVisuals';
import { ChevronDownIcon } from '../icons';
import { InlineLatex } from './InlineLatex';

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
  const { hue, radius, surface, ink, border } = nodeVisual(item, dark);
  const left = item.x < 0;
  const multiline = item.multiline;
  const displayLines = splitNodeTextLines(item.node.text);
  const canEnter = item.entry && item.tone !== 'shared';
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
    background: surface,
    color: ink,
    borderRadius: radius,
    border: border ? `2px solid ${border}` : undefined,
    boxShadow:
      (root && !item.pageRole) || item.pageFocus
        ? '0 6px 14px rgb(20 25 22 / 0.10)'
        : '0 2px 4px rgb(20 25 22 / 0.04)',

    ...(selected
      ? {
          outline: `4px solid hsl(${hue} 46% ${dark ? 72 : 38}%)`,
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
      data-mm-node-id={item.node.id}
      data-mm-root={root ? 'true' : undefined}
      className={cn('absolute cursor-default select-none', canEnter && 'flex')}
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
            'group/entry relative flex shrink-0 cursor-pointer items-center justify-center transition-colors hover:bg-current/6 focus-visible:bg-current/8 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current active:bg-current/12',
            'before:absolute before:h-8 before:w-0.5 before:rounded-full before:bg-current/20',
            'pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2',
            left
              ? 'before:right-0 pointer-coarse:after:-left-4 pointer-coarse:after:right-0'
              : 'order-last before:left-0 pointer-coarse:after:left-0 pointer-coarse:after:-right-4',
          )}
          style={{
            width: BRANCH_BUTTON_WIDTH,
            borderRadius: left
              ? `${radius - 2}px 0 0 ${radius - 2}px`
              : `0 ${radius - 2}px ${radius - 2}px 0`,
          }}
        >
          <ChevronDownIcon
            size={28}
            strokeWidth={2.2}
            className={cn(
              'opacity-75 transition-opacity group-hover/entry:opacity-100 group-focus-visible/entry:opacity-100',
              left ? 'rotate-90' : '-rotate-90',
            )}
          />
        </button>
      ) : null}

      <div
        className={cn(
          'flex h-full min-w-0 flex-1 flex-col py-4',
          multiline || item.compact ? 'px-4' : 'px-8',
        )}
      >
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
