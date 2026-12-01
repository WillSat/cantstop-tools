import { useEffect, useRef } from 'react';

const GLYPHS = [
  '图', '像', '裁', '剪', '音', '频', '文', '本', '时', '间', '符', '号', '编', '码', '正', '则',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P',
  'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '⌘', '⌁', '◐', '◑', '↻', '✂', '♪', '♫', '∞', '∑', 'π', 'Ω', '∆', '√',
  '≤', '≥', '≠', '≈', '+', '−', '×', '÷', '{', '}', '[', ']', '<', '>', '#', '%',
  '&', '@', '/', '\\', '|', '~', '^', '*', '?', '!',
] as const;

const POINT_COUNT = 210;

interface Point {
  x: number;
  y: number;
  z: number;
  glyph: string;
  color: 0 | 1 | 2;
}

function createPoints(count: number): Point[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const points: Point[] = [];

  for (let index = 0; index < count; index += 1) {
    const y = 1 - ((index + 0.5) / count) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * index;

    points.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      glyph: GLYPHS[index % GLYPHS.length],
      color: index % 29 === 0 ? 1 : index % 43 === 0 ? 2 : 0,
    });
  }

  return points;
}

const POINTS = createPoints(POINT_COUNT);

interface Palette {
  ink: string;
  accent: string;
  warn: string;
  font: string;
}

function readPalette(): Palette {
  const styles = getComputedStyle(document.documentElement);
  const font = styles.getPropertyValue('--font-mono').trim() || 'monospace';

  return {
    ink: styles.getPropertyValue('--ink').trim() || '#1b1a16',
    accent: styles.getPropertyValue('--accent').trim() || '#2e6249',
    warn: styles.getPropertyValue('--warn').trim() || '#96651f',
    font,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * A lightweight canvas character globe. Rendered in 2D with a projected
 * Fibonacci sphere, so it stays cheap: no WebGL and no per-glyph DOM.
 */
export function CharacterSphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let palette = readPalette();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let angle = 0.35;
    let tiltX = 0.08;
    let tiltY = 0;
    let targetTiltX = 0.08;
    let targetTiltY = 0;
    let frameId = 0;
    let running = false;
    let inView = true;
    let disposed = false;
    let lastTime = 0;

    const setupCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, rect.width);
      const nextHeight = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (nextWidth === width && nextHeight === height && dpr === Number(canvas.dataset.dpr)) {
        return;
      }

      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.dataset.dpr = String(dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const render = (time: number) => {
      if (!width || !height) return;

      const delta = lastTime ? Math.min((time - lastTime) / 1000, 0.05) : 0.016;
      lastTime = time;
      angle += delta * 0.18;
      tiltX += (targetTiltX - tiltX) * Math.min(1, delta * 3.2);
      tiltY += (targetTiltY - tiltY) * Math.min(1, delta * 3.2);

      const cosY = Math.cos(angle + tiltY);
      const sinY = Math.sin(angle + tiltY);
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(width, height) * 0.44;

      context.clearRect(0, 0, width, height);
      context.textAlign = 'center';
      context.textBaseline = 'middle';

      const projected = POINTS.map((point) => {
        const x1 = point.x * cosY + point.z * sinY;
        const z1 = -point.x * sinY + point.z * cosY;
        const y1 = point.y * cosX - z1 * sinX;
        const z2 = point.y * sinX + z1 * cosX;
        const depth = (z2 + 1) / 2;
        const perspective = 0.74 + depth * 0.4;

        return {
          glyph: point.glyph,
          color: point.color,
          depth,
          x: centerX + x1 * radius * perspective,
          y: centerY + y1 * radius * perspective,
        };
      });

      projected.sort((a, b) => a.depth - b.depth);

      for (const point of projected) {
        const size = 10 + point.depth * 9.5;
        context.globalAlpha = 0.12 + Math.pow(point.depth, 1.45) * 0.74;
        context.fillStyle =
          point.color === 1 ? palette.accent : point.color === 2 ? palette.warn : palette.ink;
        context.font = `500 ${size}px ${palette.font}`;
        context.fillText(point.glyph, point.x, point.y);
      }

      context.globalAlpha = 1;
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameId);
    };

    const tick = (time: number) => {
      if (!running) return;
      render(time);
      frameId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running || disposed || reduceMotion || document.hidden || !inView) return;
      running = true;
      lastTime = 0;
      frameId = requestAnimationFrame(tick);
    };

    const requestRender = () => {
      setupCanvas();
      if (reduceMotion) {
        render(performance.now());
      } else {
        start();
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false;
        if (inView) start();
        else stop();
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    const resizeObserver = new ResizeObserver(() => {
      setupCanvas();
      if (reduceMotion) render(performance.now());
    });
    resizeObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      palette = readPalette();
      if (reduceMotion) render(performance.now());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const pointerX = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 2, -1, 1);
      const pointerY = clamp(((event.clientY - rect.top) / rect.height - 0.5) * 2, -1, 1);
      targetTiltX = 0.08 + pointerY * 0.5;
      targetTiltY = pointerX * 0.38;
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      targetTiltX = 0.08;
      targetTiltY = 0;
    };

    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerout', onPointerOut, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    setupCanvas();
    requestRender();

    if (document.fonts) {
      void document.fonts.ready.then(() => {
        if (!disposed && reduceMotion) render(performance.now());
      });
    }

    return () => {
      disposed = true;
      stop();
      observer.disconnect();
      resizeObserver.disconnect();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />;
}
