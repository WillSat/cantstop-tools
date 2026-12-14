// @vitest-environment node
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { assetUrl } from './assets';
import {
  ORT_LOADER_FILE,
  ORT_MODULE_FILE,
  ORT_RUNTIME_BASE_PATH,
  ORT_VERSION,
  ORT_WASM_FILE,
  OrtRuntimeError,
  loadOrtRuntime,
  parseOrtRuntimeManifest,
  type OrtModule,
  type OrtRuntimeManifest,
} from './runtime';
import type { RuntimeProgress } from './protocol';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SYNTHETIC_CHUNK = 64;
const MAX_PART = 25 * 1024 * 1024;

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function bytes(length: number, seed: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => (index * seed + 11) % 256);
}

const MODULE_BYTES = bytes(120, 3);
const LOADER_BYTES = bytes(90, 5);
const WASM_BYTES = bytes(150, 7); // 64 + 64 + 22

function buildManifest(): OrtRuntimeManifest {
  const base = ORT_RUNTIME_BASE_PATH;
  const wasmParts = [
    { file: `${ORT_WASM_FILE}.part-0001`, start: 0, end: 64 },
    { file: `${ORT_WASM_FILE}.part-0002`, start: 64, end: 128 },
    { file: `${ORT_WASM_FILE}.part-0003`, start: 128, end: 150 },
  ].map(({ file, start, end }) => ({
    file,
    path: `${base}${file}`,
    bytes: end - start,
    sha256: sha256(WASM_BYTES.subarray(start, end)),
  }));
  return {
    runtime: 'onnxruntime-web',
    version: ORT_VERSION,
    chunkBytes: SYNTHETIC_CHUNK,
    maxPartBytes: MAX_PART,
    module: {
      path: `${base}${ORT_MODULE_FILE}`,
      bytes: MODULE_BYTES.byteLength,
      sha256: sha256(MODULE_BYTES),
    },
    loader: {
      path: `${base}${ORT_LOADER_FILE}`,
      bytes: LOADER_BYTES.byteLength,
      sha256: sha256(LOADER_BYTES),
    },
    wasm: {
      file: ORT_WASM_FILE,
      bytes: WASM_BYTES.byteLength,
      sha256: sha256(WASM_BYTES),
      parts: wasmParts,
    },
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function buildFiles(manifest: OrtRuntimeManifest): Map<string, Uint8Array> {
  const encoder = new TextEncoder();
  const files = new Map<string, Uint8Array>();
  files.set(
    assetUrl(`${ORT_RUNTIME_BASE_PATH}manifest.json`),
    encoder.encode(JSON.stringify(manifest)),
  );
  files.set(assetUrl(manifest.module.path), MODULE_BYTES);
  files.set(assetUrl(manifest.loader.path), LOADER_BYTES);
  for (const part of manifest.wasm.parts) {
    const index = Number(part.path.slice(-4)) - 1;
    const start = index * SYNTHETIC_CHUNK;
    files.set(
      assetUrl(part.path),
      WASM_BYTES.subarray(start, Math.min(WASM_BYTES.byteLength, start + SYNTHETIC_CHUNK)),
    );
  }
  return files;
}

function fetchFromFiles(files: Map<string, Uint8Array>, calls?: string[]) {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls?.push(url);
    const data = files.get(url);
    if (!data) return new Response(null, { status: 404 });
    return new Response(data as unknown as BodyInit, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  }) as unknown as typeof fetch;
}

describe('parseOrtRuntimeManifest', () => {
  it('accepts a valid manifest', () => {
    const manifest = buildManifest();
    expect(parseOrtRuntimeManifest(manifest)).toEqual(manifest);
  });

  it('rejects invalid or tampered manifests', () => {
    const cases: Array<[string, unknown, RegExp]> = [
      ['non-object', null, /missing or not an object/],
      ['wrong version', { ...buildManifest(), version: '1.30.0' }, /version must be "1.31.1"/],
      ['wrong runtime', { ...buildManifest(), runtime: 'other' }, /runtime must be/],
      ['missing wasm', { ...buildManifest(), wasm: undefined }, /missing "wasm"/],
    ];

    const badModulePath = clone(buildManifest());
    badModulePath.module.path = '/ai/ort/1.31.1/../secret.mjs';
    cases.push(['traversal module path', badModulePath, /module\.path must be/]);

    const wrongModuleFile = clone(buildManifest());
    wrongModuleFile.module.path = `${ORT_RUNTIME_BASE_PATH}other.mjs`;
    cases.push(['wrong module file', wrongModuleFile, /module\.path must be/]);

    const oversizedPart = clone(buildManifest());
    oversizedPart.wasm.parts[0].bytes = MAX_PART;
    oversizedPart.wasm.bytes = MAX_PART + 64 + 22;
    cases.push(['oversized part', oversizedPart, /under 25 MiB/]);

    const chunkMismatch = clone(buildManifest());
    chunkMismatch.wasm.parts[0].bytes = 32;
    chunkMismatch.wasm.bytes -= 32;
    cases.push(['non-final chunk size', chunkMismatch, /must equal chunkBytes/]);

    const sumMismatch = clone(buildManifest());
    sumMismatch.wasm.bytes += 1;
    cases.push(['sum mismatch', sumMismatch, /sum to/]);

    const badDigest = clone(buildManifest());
    badDigest.wasm.sha256 = 'not-a-digest';
    cases.push(['bad digest', badDigest, /wasm\.sha256/]);

    const badMaxPart = clone(buildManifest());
    badMaxPart.maxPartBytes = 10;
    cases.push(['bad maxPartBytes', badMaxPart, /maxPartBytes/]);

    for (const [label, input, expected] of cases) {
      let caught: unknown = null;
      try {
        parseOrtRuntimeManifest(input);
      } catch (error) {
        caught = error;
      }
      expect(caught, label).toBeInstanceOf(OrtRuntimeError);
      expect((caught as OrtRuntimeError).code, label).toBe('manifest');
      expect((caught as Error).message, label).toMatch(expected);
    }
  });

  it('validates the generated manifest when the ORT assets have been prepared', () => {
    const manifestPath = join(ROOT, 'public', 'ai', 'ort', ORT_VERSION, 'manifest.json');
    if (!existsSync(manifestPath)) return;
    const parsed = parseOrtRuntimeManifest(JSON.parse(readFileSync(manifestPath, 'utf8')));
    expect(parsed.version).toBe(ORT_VERSION);
    expect(parsed.wasm.parts.length).toBeGreaterThan(0);
    for (const part of parsed.wasm.parts) {
      expect(part.bytes).toBeLessThan(MAX_PART);
    }
  });
});

describe('loadOrtRuntime', () => {
  it('fetches, verifies and assembles the self-hosted runtime, then configures wasmBinary', async () => {
    const manifest = buildManifest();
    const files = buildFiles(manifest);
    const calls: string[] = [];
    const progress: RuntimeProgress[] = [];
    const fakeEnv = { wasm: {} as Record<string, unknown>, logLevel: 'verbose' as string };
    const fakeModule = {
      env: fakeEnv,
      InferenceSession: {},
      Tensor: class {},
    } as unknown as OrtModule;
    const importer = vi.fn(async (_url: string) => fakeModule);

    const ort = await loadOrtRuntime({
      fetchImpl: fetchFromFiles(files, calls),
      moduleImporter: importer,
      onProgress: (event) => progress.push(event),
    });

    expect(ort).toBe(fakeModule);
    const baseUrl = assetUrl(ORT_RUNTIME_BASE_PATH);
    expect(importer).toHaveBeenCalledTimes(1);
    expect(importer).toHaveBeenCalledWith(assetUrl(manifest.module.path));
    expect(calls).toContain(assetUrl(manifest.module.path));
    expect(calls).toContain(assetUrl(manifest.loader.path));
    for (const part of manifest.wasm.parts) expect(calls).toContain(assetUrl(part.path));
    expect(calls.every((url) => url.startsWith(baseUrl))).toBe(true);

    // env.wasm receives the reassembled, verified wasm bytes and a local base.
    expect(fakeEnv.wasm.wasmPaths).toBe(baseUrl);
    expect(fakeEnv.wasm.numThreads).toBe(1);
    expect(fakeEnv.wasm.proxy).toBe(false);
    expect(fakeEnv.logLevel).toBe('error');
    const wasmBinary = fakeEnv.wasm.wasmBinary as Uint8Array;
    expect(wasmBinary).toBeInstanceOf(Uint8Array);
    expect(wasmBinary.byteLength).toBe(WASM_BYTES.byteLength);
    expect(Array.from(wasmBinary)).toEqual(Array.from(WASM_BYTES));
    expect(sha256(wasmBinary)).toBe(manifest.wasm.sha256);

    expect(progress[0]).toEqual({ phase: 'manifest', loaded: 0, total: 0 });
    const phases = progress.map((event) => event.phase);
    expect(phases).toContain('assets');
    expect(phases).toContain('verify');
    expect(phases).toContain('import');
    const totalBytes = manifest.module.bytes + manifest.loader.bytes + manifest.wasm.bytes;
    const assets = progress.filter((event) => event.phase === 'assets');
    expect(assets[assets.length - 1]).toEqual({
      phase: 'assets',
      loaded: totalBytes,
      total: totalBytes,
    });
    expect(progress.find((event) => event.phase === 'verify')).toEqual({
      phase: 'verify',
      loaded: totalBytes,
      total: totalBytes,
    });
    expect(progress.find((event) => event.phase === 'import')).toEqual({
      phase: 'import',
      loaded: totalBytes,
      total: totalBytes,
    });
  });

  it('rejects a corrupted wasm chunk without importing the runtime', async () => {
    const manifest = buildManifest();
    const files = buildFiles(manifest);
    const corruptPartUrl = assetUrl(manifest.wasm.parts[1].path);
    const healthy = files.get(corruptPartUrl)!;
    const corrupt = new Uint8Array(healthy);
    corrupt[0] ^= 0xff;
    files.set(corruptPartUrl, corrupt);
    const importer = vi.fn();

    let caught: unknown = null;
    try {
      await loadOrtRuntime({
        fetchImpl: fetchFromFiles(files),
        moduleImporter: importer as unknown as (url: string) => Promise<OrtModule>,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(OrtRuntimeError);
    expect((caught as OrtRuntimeError).code).toBe('verify');
    expect(importer).not.toHaveBeenCalled();
  });

  it('reports a missing runtime asset as a fetch error', async () => {
    const manifest = buildManifest();
    const files = buildFiles(manifest);
    files.delete(assetUrl(manifest.module.path));
    const importer = vi.fn();

    let caught: unknown = null;
    try {
      await loadOrtRuntime({
        fetchImpl: fetchFromFiles(files),
        moduleImporter: importer as unknown as (url: string) => Promise<OrtModule>,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(OrtRuntimeError);
    expect((caught as OrtRuntimeError).code).toBe('fetch');
    expect((caught as Error).message).toMatch(/HTTP 404/);
    expect(importer).not.toHaveBeenCalled();
  });

  it('reports a missing manifest with a clear manifest error', async () => {
    let caught: unknown = null;
    try {
      await loadOrtRuntime({
        fetchImpl: (async () => new Response(null, { status: 404 })) as unknown as typeof fetch,
        moduleImporter: vi.fn() as unknown as (url: string) => Promise<OrtModule>,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(OrtRuntimeError);
    expect((caught as OrtRuntimeError).code).toBe('manifest');
    expect((caught as Error).message).toMatch(/HTTP 404/);
  });

  it('wraps dynamic import failures as an import error', async () => {
    const manifest = buildManifest();
    const files = buildFiles(manifest);
    let caught: unknown = null;
    try {
      await loadOrtRuntime({
        fetchImpl: fetchFromFiles(files),
        moduleImporter: async () => {
          throw new Error('Refused to load the script');
        },
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(OrtRuntimeError);
    expect((caught as OrtRuntimeError).code).toBe('import');
    expect((caught as Error).message).toMatch(/Refused to load/);
  });
});
