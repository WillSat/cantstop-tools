// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const BUILD_SW = path.join(ROOT, 'scripts', 'build-sw.mjs');
const TEMPLATE = path.join(ROOT, 'scripts', 'sw-template.js');
const tempDirs: string[] = [];

interface FixtureOptions {
  /** Include the parser-blocking /scripts/boot.js and /scripts/head.js files. */
  bootScripts?: boolean;
  /** Reference /scripts/boot.js from index.html without creating the file. */
  missingBootScript?: boolean;
  /** Point the Vite manifest entry at a file that does not exist. */
  missingEntryAsset?: boolean;
  /** Override the contents of the entry chunk to change the hash. */
  entrySource?: string;
}

function makeFixture(options: FixtureOptions = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cantstop-build-sw-'));
  tempDirs.push(dir);

  fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true });
  fs.copyFileSync(TEMPLATE, path.join(dir, 'scripts', 'sw-template.js'));
  fs.mkdirSync(path.join(dir, 'dist', '.vite'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'dist', 'assets'), { recursive: true });

  const includeScriptTags = options.bootScripts !== false || options.missingBootScript === true;
  const scriptTags = includeScriptTags
    ? '<script src="/scripts/boot.js"></script><script src="/scripts/head.js"></script>'
    : '';
  fs.writeFileSync(
    path.join(dir, 'dist', 'index.html'),
    `<!doctype html><html><head>${scriptTags}<link rel="icon" href="/favicon.svg"></head><body><div id="root"></div></body></html>`,
  );

  const entrySource = options.entrySource ?? 'console.log("app");';
  const entryFile = options.missingEntryAsset ? 'assets/missing-entry.js' : 'assets/index-abc.js';
  if (!options.missingEntryAsset) {
    fs.writeFileSync(path.join(dir, 'dist', entryFile), entrySource);
  }
  fs.writeFileSync(path.join(dir, 'dist', 'assets', 'index-abc.css'), 'body{color:red}');
  fs.writeFileSync(path.join(dir, 'dist', 'favicon.svg'), '<svg/>');
  fs.writeFileSync(
    path.join(dir, 'dist', 'site.webmanifest'),
    JSON.stringify({ icons: [{ src: '/icon-192.png' }] }),
  );
  fs.writeFileSync(path.join(dir, 'dist', 'icon-192.png'), 'png');

  if (options.missingBootScript) {
    // head.js exists; boot.js is intentionally absent.
    fs.mkdirSync(path.join(dir, 'dist', 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist', 'scripts', 'head.js'), 'head();');
  } else if (options.bootScripts !== false) {
    fs.mkdirSync(path.join(dir, 'dist', 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'dist', 'scripts', 'boot.js'), 'boot();');
    fs.writeFileSync(path.join(dir, 'dist', 'scripts', 'head.js'), 'head();');
  }

  fs.writeFileSync(
    path.join(dir, 'dist', '.vite', 'manifest.json'),
    JSON.stringify({
      'index.html': {
        file: entryFile,
        isEntry: true,
        css: ['assets/index-abc.css'],
        imports: [],
      },
    }),
  );
  return dir;
}

function runBuildSw(dir: string): string {
  return execFileSync(process.execPath, [BUILD_SW], { cwd: dir, encoding: 'utf8' });
}

function runBuildSwExpectingFailure(dir: string): { status: number | null; output: string } {
  try {
    execFileSync(process.execPath, [BUILD_SW], { cwd: dir, encoding: 'utf8' });
  } catch (error) {
    const failure = error as { status?: number | null; stdout?: string; stderr?: string };
    return {
      status: failure.status ?? null,
      output: `${failure.stdout ?? ''}${failure.stderr ?? ''}`,
    };
  }
  throw new Error('build-sw unexpectedly succeeded');
}

function readGeneratedSw(dir: string) {
  const source = fs.readFileSync(path.join(dir, 'dist', 'sw.js'), 'utf8');
  const version = /const VERSION = '([^']+)';/.exec(source)?.[1] ?? '';
  const shellJson = /const SHELL = (\[.*\]);/.exec(source)?.[1] ?? '[]';
  return { source, version, shell: JSON.parse(shellJson) as string[] };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('scripts/build-sw.mjs', () => {
  it('adds boot scripts from index.html to the precached shell and version hash', () => {
    const dir = makeFixture();

    const output = runBuildSw(dir);

    expect(output).toContain('generated sw.js');
    const { shell, version } = readGeneratedSw(dir);
    expect(version).toMatch(/^[0-9a-f]{16}$/);
    expect(shell).toEqual([...shell].sort());
    expect(shell).toEqual([
      '/',
      '/assets/index-abc.css',
      '/assets/index-abc.js',
      '/favicon.svg',
      '/icon-192.png',
      '/index.html',
      '/scripts/boot.js',
      '/scripts/head.js',
      '/site.webmanifest',
    ]);
    expect(fs.existsSync(path.join(dir, 'dist', '.vite'))).toBe(false);
  });

  it('is reproducible for identical build inputs', () => {
    const firstDir = makeFixture();
    const secondDir = makeFixture();

    runBuildSw(firstDir);
    runBuildSw(secondDir);

    const first = fs.readFileSync(path.join(firstDir, 'dist', 'sw.js'), 'utf8');
    const second = fs.readFileSync(path.join(secondDir, 'dist', 'sw.js'), 'utf8');
    expect(first).toBe(second);
    expect(readGeneratedSw(firstDir).version).toBe(readGeneratedSw(secondDir).version);
  });

  it('changes the version hash when a shell asset changes', () => {
    const baseDir = makeFixture();
    const changedDir = makeFixture({ entrySource: 'console.log("changed");' });

    runBuildSw(baseDir);
    runBuildSw(changedDir);

    expect(readGeneratedSw(baseDir).version).not.toBe(readGeneratedSw(changedDir).version);
  });

  it('fails without writing sw.js when a manifest asset is missing', () => {
    const dir = makeFixture({ missingEntryAsset: true });

    const result = runBuildSwExpectingFailure(dir);

    expect(result.status).not.toBe(0);
    expect(result.output).toContain('missing shell asset: /assets/missing-entry.js');
    expect(fs.existsSync(path.join(dir, 'dist', 'sw.js'))).toBe(false);
  });

  it('fails when index.html references a missing boot script', () => {
    const dir = makeFixture({ missingBootScript: true });

    const result = runBuildSwExpectingFailure(dir);

    expect(result.status).not.toBe(0);
    expect(result.output).toContain('index.html references missing boot script: /scripts/boot.js');
    expect(fs.existsSync(path.join(dir, 'dist', 'sw.js'))).toBe(false);
  });

  it('still works when no boot scripts are referenced', () => {
    const dir = makeFixture({ bootScripts: false });

    runBuildSw(dir);

    const { shell } = readGeneratedSw(dir);
    expect(shell.some((url) => url.startsWith('/scripts/'))).toBe(false);
    expect(shell).toContain('/assets/index-abc.js');
    expect(shell).toContain('/index.html');
  });
});
