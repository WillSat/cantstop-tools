import { useEffect, useRef } from 'react';
import { hexToRgb } from '../../lib/color';

interface WaterCanvasProps {
  hex: string;
}

type RGB = [number, number, number];

function mix(a: RGB, b: RGB, amount: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * amount,
    a[1] + (b[1] - a[1]) * amount,
    a[2] + (b[2] - a[2]) * amount,
  ];
}

function waterTints(hex: string): { a: RGB; b: RGB } {
  const rgb = hexToRgb(hex) ?? { r: 245, g: 102, b: 102 };
  const base: RGB = [rgb.r / 255, rgb.g / 255, rgb.b / 255];
  return {
    a: mix(base, [0, 0, 0], 0.22),
    b: mix(base, [0.76, 0.94, 1.0], 0.62),
  };
}

const VERTEX_SHADER = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const WATER_FRAGMENT_SHADER = `
precision mediump float;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;

// Directional, warped ripples. Unlike a caustic cell network this produces
// flowing bands instead of a tiled / grid-like texture.
float waterLight(vec2 p, float time) {
  float warp = sin(p.y * 3.2 + time * 0.9) * 0.35
    + sin(p.x * 2.7 - time * 0.7) * 0.25;
  vec2 q = p + vec2(warp * 0.35, warp * 0.18);

  float a = sin(q.x * 6.5 + q.y * 1.6 + sin(q.y * 4.2 + time * 1.4) * 2.1 + time * 1.6);
  float b = sin(q.y * 8.0 - q.x * 2.2 + cos(q.x * 3.6 - time * 1.1) * 2.3 - time * 1.3);
  float c = sin((q.x + q.y) * 10.5 + sin(q.x * 5.7 + time * 1.7) * 1.7 + time * 2.0);

  float value = 0.5 + 0.5 * (a * 0.45 + b * 0.35 + c * 0.2);
  return pow(value, 5.0);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float time = uTime * 0.85;

  float light = waterLight(p, time);
  float lightR = waterLight(p + vec2(0.045, 0.0), time);
  float lightG = waterLight(p + vec2(0.0, 0.038), time);
  float lightB = waterLight(p - vec2(0.045, 0.0), time);

  float halo = pow(light, 0.65) * 0.22;
  float fine = 0.5 + 0.5 * sin(
    p.y * 40.0 + sin(p.x * 6.0 + time * 1.4) * 2.8 + time * 2.6
  );
  fine = pow(fine, 14.0) * 0.22;

  float gradient = pow(clamp(uv.x, 0.0, 1.0), 1.2);
  float edge = smoothstep(0.0, 0.01, uv.y) * smoothstep(0.0, 0.01, 1.0 - uv.y);

  vec3 color = mix(
    uColorA,
    uColorB,
    clamp(light * 0.86 + halo * 0.5 + fine * 0.3, 0.0, 1.0)
  );
  color *= mix(0.94, 1.05, uv.y);
  color += vec3(0.018, 0.036, 0.05) * (halo + light * 0.2);

  // Per-channel offsets create richer spectral fringes along the water
  // highlights while keeping the pattern itself free of grid cells.
  vec3 dispersion = vec3(lightR, lightG, lightB) - light;
  color += dispersion * 1.1;
  color += vec3(0.12, 0.02, 0.18) * max(lightR - light, 0.0);
  color += vec3(0.02, 0.14, 0.1) * max(lightG - light, 0.0);
  color += vec3(0.02, 0.06, 0.2) * max(lightB - light, 0.0);

  float alpha = clamp(
    (0.05 + light * 0.6 + halo * 0.25 + fine * 0.18) * gradient * edge,
    0.0,
    0.82
  );
  gl_FragColor = vec4(color, alpha);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, WATER_FRAGMENT_SHADER);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function WaterCanvas({ hex }: WaterCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tintRef = useRef(waterTints(hex));
  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    tintRef.current = waterTints(hex);
    drawStaticRef.current?.();
  }, [hex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: false,
      powerPreference: 'low-power',
    });
    if (!gl) return;

    const program = createProgram(gl);
    if (!program) return;

    gl.useProgram(program);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const resolution = gl.getUniformLocation(program, 'uResolution');
    const time = gl.getUniformLocation(program, 'uTime');
    const colorA = gl.getUniformLocation(program, 'uColorA');
    const colorB = gl.getUniformLocation(program, 'uColorB');

    let width = 0;
    let height = 0;
    let frame = 0;
    let lastFrame = 0;
    let visible = true;
    let disposed = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
      const nextWidth = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const nextHeight = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (nextWidth === width && nextHeight === height) return;
      width = nextWidth;
      height = nextHeight;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.uniform2f(resolution, width, height);
    };

    const draw = (seconds: number) => {
      if (disposed) return;
      if (width <= 1 || height <= 1) return;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.uniform1f(time, seconds);
      const tint = tintRef.current;
      gl.uniform3f(colorA, tint.a[0], tint.a[1], tint.a[2]);
      gl.uniform3f(colorB, tint.b[0], tint.b[1], tint.b[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    drawStaticRef.current = () => draw(performance.now() / 1000);

    const loop = (now: number) => {
      if (disposed) return;
      frame = window.requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (now - lastFrame < 1000 / 30) return;
      lastFrame = now;
      draw(now / 1000);
    };

    resize();
    if (reducedMotion) {
      draw(0);
    } else {
      frame = window.requestAnimationFrame(loop);
    }

    const resizeObserver = new ResizeObserver(() => {
      resize();
      if (reducedMotion) draw(0);
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { rootMargin: '120px' },
    );
    intersectionObserver.observe(canvas);

    return () => {
      disposed = true;
      drawStaticRef.current = null;
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 right-0 z-0 h-full w-[62%]"
    />
  );
}
