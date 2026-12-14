import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** id of the heading that names the dialog */
  labelledBy: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  closeOnEscape?: boolean;
  dismissOnBackdrop?: boolean;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusableIn(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) =>
      !element.hasAttribute('hidden') &&
      !element.closest('[hidden]') &&
      element.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Shared modal dialog: portals to <body>, marks the app root inert, traps Tab
 * and restores focus to the trigger on close. Overlay colour comes from the
 * theme-aware --scrim token.
 */
export function Dialog({
  open,
  onClose,
  labelledBy,
  initialFocusRef,
  className,
  closeOnEscape = true,
  dismissOnBackdrop = true,
  children,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const closeOnEscapeRef = useRef(closeOnEscape);
  onCloseRef.current = onClose;
  closeOnEscapeRef.current = closeOnEscape;

  useEffect(() => {
    if (!open) return;

    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = document.getElementById('root');
    const rootWasInert = root?.hasAttribute('inert') ?? false;
    const previousOverflow = document.body.style.overflow;

    if (root && !rootWasInert) root.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    const timer = window.setTimeout(() => {
      const target =
        initialFocusRef?.current && !initialFocusRef.current.hasAttribute('disabled')
          ? initialFocusRef.current
          : ((panel ? focusableIn(panel)[0] : null) ?? panel);
      target?.focus({ preventScroll: true });
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && closeOnEscapeRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = focusableIn(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (root && !rootWasInert) root.removeAttribute('inert');
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) {
        window.setTimeout(() => previousFocus.focus({ preventScroll: true }), 0);
      }
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[96] flex items-end justify-center bg-scrim p-4 backdrop-blur-sm sm:items-center"
      onPointerDown={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={cn(
          'w-full rounded-2xl border border-line bg-surface p-5 text-left shadow-float outline-none',
          className,
        )}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
