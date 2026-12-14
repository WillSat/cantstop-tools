import type { CanvasPatternId } from '../../lib/mindmap';

/** Canvas background pattern rendered behind the node layer. */
export function CanvasPattern({ pattern, dark }: { pattern: CanvasPatternId; dark: boolean }) {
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
