import { useEffect, useRef } from 'react';

const MATH_GREEK = 'αβγδεζηθικλμνξοπρστυφχψωςϵϑϕΓΔΘΛΞΠΣΦΨΩ'.split('');
const GLYPHS = [
  ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&@$'.split(''),
  ...MATH_GREEK,
];
const POINT_COUNT = 1200;
const LINE_MAX = 16;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 16;
const ATLAS_CELL = 64;

const VERTEX_SHADER = `
  attribute vec3 aPosition;
  attribute vec2 aCorner;
  attribute float aGlyph;
  attribute float aTint;

  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uMobile;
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
    vec3 p = rotateSphere(aPosition, 0.08, uTime * 0.18);
    if (abs(p.y) > 0.3420201433) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float depth = (p.z + 1.0) * 0.5;
    // Real perspective camera at four sphere radii. The same inverse-distance
    // factor drives both the projected center and the glyph quad size.
    float cameraDistance = 4.0;
    float projection = cameraDistance / (cameraDistance - p.z);
    float radius = uResolution.y * 1.4619;
    vec2 center = vec2(uResolution.x * mix(0.72, 0.82, uMobile), uResolution.y * 0.5);
    float glyphSize = 15.5 * projection;
    vec2 screen = vec2(
      center.x + p.x * radius * projection + aCorner.x * glyphSize * 0.5,
      center.y - p.y * radius * projection - aCorner.y * glyphSize * 0.5
    );
    vec2 clip = (screen / uResolution) * 2.0 - 1.0;

    gl_Position = vec4(clip.x, -clip.y, -p.z, 1.0);

    float col = mod(aGlyph, ${ATLAS_COLS}.0);
    float row = floor(aGlyph / ${ATLAS_COLS}.0);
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

const LINE_VERTEX_SHADER = `
  attribute vec3 aStart;
  attribute vec3 aEnd;
  attribute float aT;
  attribute float aSide;
  attribute float aLineStart;

  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uMobile;

  varying float vAlpha;

  vec3 rotateSphere(vec3 p, float ax, float ay) {
    float cy = cos(ay);
    float sy = sin(ay);
    p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);

    float cx = cos(ax);
    float sx = sin(ax);
    return vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
  }

  vec2 projectPoint(vec3 p, out float zValue) {
    vec3 rotated = rotateSphere(p, 0.08, uTime * 0.18);
    float cameraDistance = 4.0;
    float projection = cameraDistance / (cameraDistance - rotated.z);
    float radius = uResolution.y * 1.4619;
    vec2 center = vec2(uResolution.x * mix(0.72, 0.82, uMobile), uResolution.y * 0.5);
    zValue = rotated.z;
    return vec2(
      center.x + rotated.x * radius * projection,
      center.y - rotated.y * radius * projection
    );
  }

  void main() {
    float startZ;
    float endZ;
    vec2 start = projectPoint(aStart, startZ);
    vec2 end = projectPoint(aEnd, endZ);
    vec2 delta = end - start;
    float lineLength = length(delta);
    vec2 direction = lineLength > 0.0001 ? delta / lineLength : vec2(1.0, 0.0);
    vec2 normal = vec2(-direction.y, direction.x);
    float halfWidth = 1.1;
    vec2 screen = mix(start, end, aT) + normal * aSide * halfWidth;
    vec2 clip = (screen / uResolution) * 2.0 - 1.0;

    gl_Position = vec4(clip.x, -clip.y, -mix(startZ, endZ, aT), 1.0);

    float age = uTime - aLineStart;
    float fadeIn = smoothstep(0.0, 0.18, age);
    // Hold for five seconds, then fade out.
    float fadeOut = 1.0 - smoothstep(5.18, 5.58, age);
    float depthFactor = mix((startZ + 1.0) * 0.5, (endZ + 1.0) * 0.5, aT);
    float depthAlpha = mix(0.16, 1.0, depthFactor);
    vAlpha = 0.55 * fadeIn * fadeOut * depthAlpha;
  }
`;

const LINE_FRAGMENT_SHADER = `
  precision mediump float;

  uniform vec3 uLineColor;

  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    gl_FragColor = vec4(uLineColor, vAlpha);
  }
`;

interface SpherePoint {
  index: number;
  x: number;
  y: number;
  z: number;
  glyph: number;
  tint: 0 | 1 | 2;
}

function createSpherePoints(): SpherePoint[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const pairCount = POINT_COUNT / 2;
  const points: SpherePoint[] = [];

  // Build antipodal pairs so a centre-crossing connection can terminate on
  // two real glyphs. The upper hemisphere is sampled uniformly, then mirrored.
  for (let pair = 0; pair < pairCount; pair += 1) {
    const y = (pair + 0.5) / pairCount;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * pair;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    const base = points.length;
    const makePoint = (px: number, py: number, pz: number, index: number): SpherePoint => ({
      index,
      x: px,
      y: py,
      z: pz,
      glyph: Math.floor(Math.random() * GLYPHS.length),
      tint: index % 29 === 0 ? 1 : index % 43 === 0 ? 2 : 0,
    });
    points.push(makePoint(x, y, z, base));
    points.push(makePoint(-x, -y, -z, base + 1));
  }

  return points;
}

const SPHERE_POINTS = createSpherePoints();
const CONNECTABLE_POINTS = SPHERE_POINTS.filter((point) => Math.abs(point.y) <= 0.3);
const CENTER_PAIRS: Array<{ start: SpherePoint; end: SpherePoint }> = [];
for (let index = 0; index < SPHERE_POINTS.length; index += 2) {
  const start = SPHERE_POINTS[index];
  const end = SPHERE_POINTS[index + 1];
  if (start && end && Math.abs(start.y) <= 0.3) {
    CENTER_PAIRS.push({ start, end });
  }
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

function createProgram(
  gl: WebGLRenderingContext,
  vertexSource: string,
  fragmentSource: string,
): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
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
  for (const point of SPHERE_POINTS) {
    for (const [cornerX, cornerY] of corners) {
      data[offset] = point.x;
      data[offset + 1] = point.y;
      data[offset + 2] = point.z;
      data[offset + 3] = cornerX;
      data[offset + 4] = cornerY;
      data[offset + 5] = point.glyph;
      data[offset + 6] = point.tint;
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
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
    const geometry = createGeometry(gl);
    const lineProgram = createProgram(gl, LINE_VERTEX_SHADER, LINE_FRAGMENT_SHADER);
    const lineGeometry = lineProgram ? gl.createBuffer() : null;
    if (!program || !geometry) {
      if (program) gl.deleteProgram(program);
      if (geometry) gl.deleteBuffer(geometry);
      if (lineProgram) gl.deleteProgram(lineProgram);
      if (lineGeometry) gl.deleteBuffer(lineGeometry);
      return;
    }

    const texture = gl.createTexture();
    if (!texture) {
      gl.deleteProgram(program);
      gl.deleteBuffer(geometry);
      if (lineProgram) gl.deleteProgram(lineProgram);
      if (lineGeometry) gl.deleteBuffer(lineGeometry);
      return;
    }

    const positionLoc = gl.getAttribLocation(program, 'aPosition');
    const cornerLoc = gl.getAttribLocation(program, 'aCorner');
    const glyphLoc = gl.getAttribLocation(program, 'aGlyph');
    const tintLoc = gl.getAttribLocation(program, 'aTint');
    const resolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const mobileLoc = gl.getUniformLocation(program, 'uMobile');
    const timeLoc = gl.getUniformLocation(program, 'uTime');
    const inkLoc = gl.getUniformLocation(program, 'uInk');
    const accentLoc = gl.getUniformLocation(program, 'uAccent');
    const warnLoc = gl.getUniformLocation(program, 'uWarn');
    const atlasLoc = gl.getUniformLocation(program, 'uAtlas');

    const lineStartLoc = lineProgram ? gl.getAttribLocation(lineProgram, 'aStart') : -1;
    const lineEndLoc = lineProgram ? gl.getAttribLocation(lineProgram, 'aEnd') : -1;
    const lineTLoc = lineProgram ? gl.getAttribLocation(lineProgram, 'aT') : -1;
    const lineSideLoc = lineProgram ? gl.getAttribLocation(lineProgram, 'aSide') : -1;
    const lineStartTimeLoc = lineProgram
      ? gl.getAttribLocation(lineProgram, 'aLineStart')
      : -1;
    const lineResolutionLoc = lineProgram
      ? gl.getUniformLocation(lineProgram, 'uResolution')
      : null;
    const lineMobileLoc = lineProgram ? gl.getUniformLocation(lineProgram, 'uMobile') : null;
    const lineTimeLoc = lineProgram ? gl.getUniformLocation(lineProgram, 'uTime') : null;
    const lineColorLoc = lineProgram ? gl.getUniformLocation(lineProgram, 'uLineColor') : null;

    const bindGlyphGeometry = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      const stride = 7 * 4;
      gl.enableVertexAttribArray(positionLoc);
      gl.vertexAttribPointer(positionLoc, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(cornerLoc);
      gl.vertexAttribPointer(cornerLoc, 2, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(glyphLoc);
      gl.vertexAttribPointer(glyphLoc, 1, gl.FLOAT, false, stride, 5 * 4);
      gl.enableVertexAttribArray(tintLoc);
      gl.vertexAttribPointer(tintLoc, 1, gl.FLOAT, false, stride, 6 * 4);
    };

    const bindLineGeometry = () => {
      if (!lineGeometry) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, lineGeometry);
      const stride = 9 * 4;
      gl.enableVertexAttribArray(lineStartLoc);
      gl.vertexAttribPointer(lineStartLoc, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(lineEndLoc);
      gl.vertexAttribPointer(lineEndLoc, 3, gl.FLOAT, false, stride, 3 * 4);
      gl.enableVertexAttribArray(lineTLoc);
      gl.vertexAttribPointer(lineTLoc, 1, gl.FLOAT, false, stride, 6 * 4);
      gl.enableVertexAttribArray(lineSideLoc);
      gl.vertexAttribPointer(lineSideLoc, 1, gl.FLOAT, false, stride, 7 * 4);
      gl.enableVertexAttribArray(lineStartTimeLoc);
      gl.vertexAttribPointer(lineStartTimeLoc, 1, gl.FLOAT, false, stride, 8 * 4);
    };

    const lineData = new Float32Array(LINE_MAX * 6 * 9);
    if (lineGeometry) {
      gl.bindBuffer(gl.ARRAY_BUFFER, lineGeometry);
      gl.bufferData(gl.ARRAY_BUFFER, lineData.byteLength, gl.DYNAMIC_DRAW);
    }

    gl.useProgram(program);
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
    let mobileMode = 0;
    let frameId = 0;
    let running = false;
    let inView = true;
    let disposed = false;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, rect.width);
      const nextHeight = Math.max(1, rect.height);
      mobileMode = window.innerWidth < 1024 ? 1 : 0;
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

    interface ActiveLine {
      start: SpherePoint;
      end: SpherePoint;
      startTime: number;
    }

    let activeLines: ActiveLine[] = [];
    let lastLineSpawn = -1;

    const syncLines = () => {
      if (!lineGeometry) return;
      const corners = [
        [0, -1],
        [1, -1],
        [0, 1],
        [0, 1],
        [1, -1],
        [1, 1],
      ];
      let offset = 0;
      for (const line of activeLines) {
        for (const [t, side] of corners) {
          lineData[offset] = line.start.x;
          lineData[offset + 1] = line.start.y;
          lineData[offset + 2] = line.start.z;
          lineData[offset + 3] = line.end.x;
          lineData[offset + 4] = line.end.y;
          lineData[offset + 5] = line.end.z;
          lineData[offset + 6] = t;
          lineData[offset + 7] = side;
          lineData[offset + 8] = line.startTime;
          offset += 9;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, lineGeometry);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, lineData.subarray(0, offset));
    };

    const refreshPointGlyph = (point: SpherePoint) => {
      const glyph = Math.floor(Math.random() * GLYPHS.length);
      point.glyph = glyph;
      const value = new Float32Array([glyph]);
      gl.bindBuffer(gl.ARRAY_BUFFER, geometry);
      for (let vertex = 0; vertex < 6; vertex += 1) {
        const offset = (point.index * 6 + vertex) * 7 + 5;
        gl.bufferSubData(gl.ARRAY_BUFFER, offset * 4, value);
      }
    };

    const spawnLine = (nowSeconds: number) => {
      if (!lineProgram || !lineGeometry || CONNECTABLE_POINTS.length < 2) return;
      let start: SpherePoint;
      let end: SpherePoint;

      if (Math.random() < 0.5 && CENTER_PAIRS.length > 0) {
        const pair = CENTER_PAIRS[Math.floor(Math.random() * CENTER_PAIRS.length)];
        start = pair.start;
        end = pair.end;
      } else {
        const firstIndex = Math.floor(Math.random() * CONNECTABLE_POINTS.length);
        let secondIndex = Math.floor(Math.random() * CONNECTABLE_POINTS.length);
        let attempts = 0;
        while (secondIndex === firstIndex && attempts < 16) {
          secondIndex = Math.floor(Math.random() * CONNECTABLE_POINTS.length);
          attempts += 1;
        }
        if (secondIndex === firstIndex) return;
        start = CONNECTABLE_POINTS[firstIndex];
        end = CONNECTABLE_POINTS[secondIndex];
      }

      refreshPointGlyph(start);
      refreshPointGlyph(end);
      activeLines.push({ start, end, startTime: nowSeconds });
      if (activeLines.length > LINE_MAX) activeLines.shift();
      syncLines();
    };

    const pruneLines = (nowSeconds: number) => {
      const alive = activeLines.filter((line) => nowSeconds - line.startTime < 5.7);
      if (alive.length !== activeLines.length) {
        activeLines = alive;
        syncLines();
      }
    };

    const draw = (now: number) => {
      if (!width || !height) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      gl.depthMask(true);
      gl.useProgram(program);
      bindGlyphGeometry();
      gl.uniform2f(resolutionLoc, width, height);
      gl.uniform1f(timeLoc, now * 0.001);
      gl.uniform1f(mobileLoc, mobileMode);
      gl.uniform3fv(inkLoc, palette.ink);
      gl.uniform3fv(accentLoc, palette.accent);
      gl.uniform3fv(warnLoc, palette.warn);
      gl.drawArrays(gl.TRIANGLES, 0, POINT_COUNT * 6);

      if (
        lineProgram &&
        lineGeometry &&
        lineResolutionLoc &&
        lineMobileLoc &&
        lineTimeLoc &&
        lineColorLoc &&
        activeLines.length > 0
      ) {
        gl.useProgram(lineProgram);
        bindLineGeometry();
        gl.uniform2f(lineResolutionLoc, width, height);
        gl.uniform1f(lineTimeLoc, now * 0.001);
        gl.uniform1f(lineMobileLoc, mobileMode);
        gl.uniform3fv(lineColorLoc, palette.accent);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, 0, activeLines.length * 6);
        gl.depthMask(true);
      }
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameId);
    };

    const frame = (now: number) => {
      if (!running) return;
      const nowSeconds = now * 0.001;
      if (nowSeconds - lastLineSpawn >= 0.5) {
        spawnLine(nowSeconds);
        lastLineSpawn = nowSeconds;
      }
      pruneLines(nowSeconds);
      draw(now);
      frameId = requestAnimationFrame(frame);
    };

    const start = () => {
      if (running || disposed || reduceMotion || document.hidden || !inView) return;
      running = true;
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

    const onVisibilityChange = () => {
      if (document.hidden) stop();
      else start();
    };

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
      document.removeEventListener('visibilitychange', onVisibilityChange);
      gl.deleteTexture(texture);
      gl.deleteBuffer(geometry);
      gl.deleteProgram(program);
      if (lineGeometry) gl.deleteBuffer(lineGeometry);
      if (lineProgram) gl.deleteProgram(lineProgram);
    };
  }, []);

  return <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />;
}
