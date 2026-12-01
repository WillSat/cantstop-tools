import { useEffect, useRef } from 'react';

const MATH_GREEK = 'αβγδεζηθικλμνξοπρστυφχψωςϵϑϕΓΔΘΛΞΠΣΦΨΩ'.split('');
const GLYPHS = [
  ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$'.split(''),
  ...MATH_GREEK,
];
const POINT_COUNT = 800;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 16;
const ATLAS_CELL = 64;

const VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute vec2 aCorner;
  attribute float aSeed;
  attribute float aTint;

  uniform vec2 uResolution;
  uniform vec2 uTilt;
  uniform float uTime;
  uniform vec3 uInk;
  uniform vec3 uAccent;
  uniform vec3 uWarn;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  vec3 rotateSphere(vec3 p, float ax, float ay) {
    float cy = cos(ay);
    float sy = sin(ay);
    p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);

    float cx = cos(ax);
    float sx = sin(ax);
    return vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  }

  void main() {
    vec3 p = rotateSphere(aPosition, 0.08 + uTilt.x, uTime * 0.18 + uTilt.y);
    float depth = (p.z + 1.0) * 0.5;
    float perspective = 0.74 + depth * 0.4;
    float radius = min(uResolution.y * 1.02, uResolution.x * 0.26);
    vec2 center = vec2(uResolution.x * 0.74, uResolution.y * 0.50);
    float glyphSize = mix(11.0, 20.0, depth);
    vec2 screen = center + p.xy * radius * perspective + aCorner * glyphSize * 0.5;
    vec2 clip = (screen / uResolution) * 2.0 - 1.0;

    gl_Position = vec4(clip.x, -clip.y, -p.z, 1.0);

    float period = 5.0;
    float step = floor((uTime + aSeed * period) / period);
    float random = fract(sin(dot(vec2(aSeed, step), vec2(12.9898, 78.233))) * 43758.5453);
    float cell = floor(random * ${GLYPHS.length}.0);
    float col = mod(cell, ${ATLAS_COLS}.0);
    float row = floor(cell / ${ATLAS_COLS}.0);
    vec2 localUv = aCorner * 0.5 + 0.5;
    vUv = vec2(
      (col + localUv.x) / ${ATLAS_COLS}.0,
      (row + 1.0 - localUv.y) / ${ATLAS_ROWS}.0
    );

    vColor = aTint < 0.5 ? uInk : (aTint < 1.5 ? uAccent : uWarn);
    vAlpha = 0.12 + pow(depth, 1.45) * 0.76;
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;

  uniform sampler2D uAtlas;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float alpha = texture2D(uAtlas, vUv).a;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(vColor, alpha * vAlpha);
  }
`;

function fract(value: number): number {
  return value - Math.floor(value);
}

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const match = /^#([\da-f]{6})$/i.exec(hex.trim());
  if (!match) return fallback;
  const value = Number.parseInt(match[1], 16);
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function readPalette() {
  const styles = getComputedStyle(document.documentElement);
  return {
    ink: hexToRgb(styles.getPropertyValue('--ink'), [0.1, 0.1, 0.085]),
    accent: hexToRgb(styles.getPropertyValue('--accent'), [0.18, 0.38, 0.28]),
    warn: hexToRgb(styles.getPropertyValue('--warn'), [0.58, 0.4, 0.12]),
  };
}

function createAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * ATLAS_CELL;
  canvas.height = ATLAS_ROWS * ATLAS_CELL;
  const context = canvas.getContext('2d');
  if (!context) return canvas;

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffffff';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = '700 46px "JetBrains Mono Variable", ui-monospace, monospace';

  GLYPHS.forEach((glyph, index) => {
    const col = index % ATLAS_COLS;
    const row = Math.floor(index / ATLAS_COLS);
    context.fillText(
      glyph,
      col * ATLAS_CELL + ATLAS_CELL / 2,
      row * ATLAS_CELL + ATLAS_CELL / 2 + 2,
    );
  });

  return canvas;
}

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
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }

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

function createGeometry(gl: WebGLRenderingContext): WebGLBuffer | null {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const corners = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ];
  const data = new Float32Array(POINT_COUNT * corners.length * 7);

  let offset = 0;
  for (let index = 0; index < POINT_COUNT; index += 1) {
    const y = 1 - ((index + 0.5) / POINT_COUNT) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * index;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    const seed = fract(Math.sin((index + 1) * 12.9898) * 43758.5453);
    const tint = index % 29 === 0 ? 1 : index % 43 === 0 ? 2 : 0;

    for (const [cornerX, cornerY] of corners) {
      data[offset] = x;
      data[offset + 1] = y;
      data[offset + 2] = z;
      data[offset + 3] = cornerX;
      data[offset + 4] = cornerY;
      data[offset + 5] = seed;
      data[offset + 6] = tint;
      offset += 7;
    }
  }

  const buffer = gl.createBuffer();
  if (!buffer) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buffer;
}

/**
 * GPU-rendered character globe. All glyph animation, rotation and projection
 * happen in one WebGL draw call; no per-glyph DOM or per-frame text layout.
 */
export function CharacterSphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
    if (!gl) return;

    const program = createProgram(gl);
    const geometry = createGeometry(gl);
    if (!program || !geometry) {
      if (program) gl.deleteProgram(program);
      if (geometry) gl.deleteBuffer(geometry);
      return;
    }

    const texture = gl.createTexture();
    if (!texture) {
      gl.deleteProgram(program);
      gl.deleteBuffer(geometry);
      return;
    }

    const positionLoc = gl.getAttribLocation(program, 'aPosition');
    const cornerLoc = gl.getAttribLocation(program, 'aCorner');
    const seedLoc = gl.getAttribLocation(program, 'aSeed');
    const tintLoc = gl.getAttribLocation(program, 'aTint');
    const resolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const tiltLoc = gl.getUniformLocation(program, 'uTilt');
    const timeLoc = gl.getUniformLocation(program, 'uTime');
    const inkLoc = gl.getUniformLocation(program, 'uInk');
    const accentLoc = gl.getUniformLocation(program, 'uAccent');
    const warnLoc = gl.getUniformLocation(program, 'uWarn');
    const atlasLoc = gl.getUniformLocation(program, 'uAtlas');

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
    const stride = 7 * 4;
    gl.enableVertexAttribArray(positionLoc);
    gl.vertexAttribPointer(positionLoc, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(cornerLoc);
    gl.vertexAttribPointer(cornerLoc, 2, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(seedLoc);
    gl.vertexAttribPointer(seedLoc, 1, gl.FLOAT, false, stride, 5 * 4);
    gl.enableVertexAttribArray(tintLoc);
    gl.vertexAttribPointer(tintLoc, 1, gl.FLOAT, false, stride, 6 * 4);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(atlasLoc, 0);

    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);

    let palette = readPalette();
    let width = 0;
    let height = 0;
    let dpr = 1;
    let tiltX = 0.08;
    let tiltY = 0;
    let targetTiltX = 0.08;
    let targetTiltY = 0;
    let frameId = 0;
    let running = false;
    let inView = true;
    let disposed = false;
    let lastTime = 0;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, rect.width);
      const nextHeight = Math.max(1, rect.height);
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        nextWidth === width &&
        nextHeight === height &&
        nextDpr === dpr &&
        canvas.width === Math.round(nextWidth * nextDpr)
      ) {
        return;
      }

      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (reduceMotion) draw(performance.now());
    };

    const uploadAtlas = () => {
      const atlas = createAtlas();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    };

    const draw = (now: number) => {
      if (!width || !height) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      gl.uniform2f(resolutionLoc, width, height);
      gl.uniform2f(tiltLoc, tiltX, tiltY);
      gl.uniform1f(timeLoc, now * 0.001);
      gl.uniform3fv(inkLoc, palette.ink);
      gl.uniform3fv(accentLoc, palette.accent);
      gl.uniform3fv(warnLoc, palette.warn);
      gl.drawArrays(gl.TRIANGLES, 0, POINT_COUNT * 6);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameId);
    };

    const frame = (now: number) => {
      if (!running) return;
      const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;
      tiltX += (targetTiltX - tiltX) * Math.min(1, delta * 3.2);
      tiltY += (targetTiltY - tiltY) * Math.min(1, delta * 3.2);
      draw(now);
      frameId = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running || disposed || reduceMotion || document.hidden || !inView) return;
      running = true;
      lastTime = 0;
      frameId = requestAnimationFrame(frame);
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
      resize();
      start();
    });
    resizeObserver.observe(canvas);

    const themeObserver = new MutationObserver(() => {
      palette = readPalette();
      if (reduceMotion) draw(performance.now());
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetTiltX = 0.08 + Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2)) * 0.5;
      targetTiltY = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2)) * 0.38;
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

    uploadAtlas();
    resize();
    if (reduceMotion) draw(performance.now());
    else start();

    if (document.fonts) {
      void document.fonts.ready.then(() => {
        if (disposed) return;
        uploadAtlas();
        if (reduceMotion) draw(performance.now());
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
      gl.deleteTexture(texture);
      gl.deleteBuffer(geometry);
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />;
}
