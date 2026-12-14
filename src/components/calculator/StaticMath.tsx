import { useEffect, useRef } from 'react';
import { cn } from '../../lib/utils';
import './mathlive';

interface StaticMathProps {
  latex: string;
  /** Display style for standalone results; text style for inline chips. */
  display?: boolean;
  /** Decorative copy: hidden from assistive tech (the caller provides a label). */
  decorative?: boolean;
  className?: string;
}

/**
 * Typeset, non-interactive MathLive rendering (`<math-span>`).
 *
 * MathLive renders asynchronously into the element's shadow root; recreating
 * the element when the LaTeX changes is cheap and avoids stale render state.
 */
export function StaticMath({
  latex,
  display = false,
  decorative = false,
  className,
}: StaticMathProps) {
  const mountRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const node = document.createElement('math-span');
    node.textContent = latex;
    node.setAttribute('mode', display ? 'displaystyle' : 'textstyle');
    node.style.color = 'inherit';
    node.style.fontSize = 'inherit';
    if (decorative) node.setAttribute('aria-hidden', 'true');
    mount.appendChild(node);

    return () => {
      node.remove();
    };
  }, [latex, display, decorative]);

  return (
    <span
      ref={mountRef}
      className={cn('inline-block max-w-full align-middle leading-none', className)}
    >
      {/* MathLive mounts the typeset node here. */}
    </span>
  );
}
