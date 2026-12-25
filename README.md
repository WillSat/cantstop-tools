# Cantstop Tools

[cantstop.win](https://cantstop.win)

A browser-native toolbox. No accounts, no uploads, no server-side processing — tools run locally in your browser.

The interface defaults to English; Chinese lives under `/zh`. Use the `EN / 中文` control in the header to switch; the choice is remembered for later visits, and `/zh` URLs always show Chinese.

## Offline

The production build registers a service worker. The app shell and the tools you use are cached for later offline use. The footer's **Offline cache** menu shows storage usage, cache groups (app shell, tool resources and AI models), install/update controls and a **Clear offline cache** action. When online and a new build is ready, an **Update** prompt applies it and reloads; the full-screen mind map does not show the prompt, so open another page to update.

Clearing the cache removes cached app shell files, tool resources and downloaded AI models. While you are online, the current app shell is rebuilt automatically and the assets already loaded on the open page are cached again — use each other tool once more to cache its assets for offline use. If you are offline, reconnect and reload before relying on offline mode; the menu says when the app shell is not cached. AI models are downloaded and verified again the next time you use AI Super Resolution. Clearing the cache does not delete your files or saved mind maps (mind maps live in IndexedDB, with a localStorage fallback). A tool or feature you have never used may need a network connection once.

## Tools

The same tools, grouped by category, are shown on the home page, driven by [`src/data/tools.json`](src/data/tools.json).

- **Mind Map** — full-screen, page-per-root mind maps with automatic single-chain expansion, one focused branch page, tiered shared-node columns, multiple locally saved files in IndexedDB (localStorage fallback), autosave with backup/retry prompts when storage fails, JSON backup/import, and image/PDF export.
- **Image Studio** — crop by ratio or pixels, correct perspective, build edge-aligned collages with proportional image scaling and a transparent background, split a square selection into 2 × 2 or 3 × 3 grids, then batch convert HEIC, AVIF, JPEG XL, PNG, WebP and JPG inputs to PNG, JPG, WebP, AVIF or JPEG XL with lossy or lossless output. Edits flow into one final export step, with lossless PNG as the default.
- **AI Super Resolution** — upscale photos 2× (Real-ESRGAN x2plus) and anime 4× (Real-ESRGAN anime 6B) locally on WebGPU with ONNX Runtime Web 1.31.1. The runtime and model weights are self-hosted and served from this site in chunks smaller than 25 MiB; every runtime and model chunk is SHA-256 verified before use, and nothing is uploaded. Model chunks are cached in the browser and re-verified on later reads; the tool reports separate runtime and model progress.
- **PDF Toolkit** — view metadata, add or remove pages, rotate, mirror and black-and-white pages, convert between PDF and images, and add or remove AES-256 passwords.
- **Live Spectrogram** — real-time spectrum from microphone or audio files, with peak hold, peak labels and a scrolling spectrogram.
- **Metronome** — BPM or seconds per beat, with three preset sounds.
- **Encode & Encrypt** — Base64 / URL / Hex, MD5 / SHA hashing and AES-256-GCM for text, plus Base64 and hashing for images.
- **Timestamp Converter** — convert Unix timestamps to ISO 8601, local time, RFC 2822 and more.
- **Special Symbols** — 26 categories of Unicode symbols, browsable and one-click copyable.
- **Regex Tester** — worker-based matching with editable test copy, flags, highlighting and capture groups.
- **Fancy Text Generator** — convert letters into 13 Unicode styles including mathematical, script, fraktur, double-struck, monospace, circled and squared alphabets.
- **World Clock** — compare live clocks and plan meetings across time zones with an interactive timeline and daylight saving adjustments.
- **Date Calculator** — find the number of days, weekdays and weekend days between dates, or shift a date by days, weekdays, weeks, months or years.
- **Unicode Inspector** — inspect Unicode code points, invisible characters, zero-width spaces, UTF-8 bytes and UTF-16 units in pasted text.
- **Timer & Stopwatch** — run independent countdown timers, record stopwatch laps and view each clock in full screen.
- **Reaction Time Test** — multi-round visual reaction timing with false-start detection and fastest / slowest / average results.
- **Schulte Table** — shuffled number-grid attention test with 3×3–6×6 grids, a timer, mistake tracking and pass / excellent reference times.
- **Random Numbers & Draws** — generate random integers with or without repeats, draw names from a list or split participants into balanced groups.
- **Chmod Calculator** — translate Unix file permissions between octal, symbolic notation and permission checkboxes, and copy a ready-to-run `chmod` command.
- **Base Converter** — exact BigInt conversion between binary, octal, decimal, hexadecimal and base 24.
- **Data Format Converter** — convert between CSV, JSON, YAML and Java properties, with upload, paste, copy and download.
- **Advanced Calculator** — typeset formula editing, exact and high-precision evaluation, and equation solving.
- **Crontab Calculator** — preview the next runs of a cron expression in your local time zone.
- **LaTeX Formula Renderer** — compose formulas visually or in LaTeX with seven symbol categories, preview them live, and copy the source, MathML, SVG or 4× PNG, or download transparent SVG, 4× PNG or an editable Word (.docx) equation.
- **Color Tool** — visual color workspace with 8-format conversion, an interactive color plane and hue wheel, and same-hue, complementary, split-complementary, triadic and square palettes.
- **Image Privacy** — cover, pixelate or blur selected areas and export a flattened PNG or JPEG without source metadata.
- **Scientific Plot Studio** — paste CSV or TSV, import a file or edit cells to create 16 chart types, including violin, paired, ECDF and heatmap plots. Add error bars, fit lines, shared-axis panels and draggable vector annotations. Save editable JSON projects or export SVG and 1×–4× PNG locally.
- **Color Discrimination Test** — find the odd shade in progressively harder grids, with timed and practice modes.
- **Color Vision Test** — identify digits and ring gaps in randomized dot patterns. Bayesian adaptive trials estimate three color thresholds, with model intervals, site-relative sensitivity, response checks and separate accuracy. This uncalibrated browser self-check has no clinical validation.
- **Screen Test** — inspect solid colors, gray steps, gradients and moving targets in full screen, with display metrics and a browser frame rate estimate.

## Development

### Requirements

- Node.js **>= 22.13.0** (`.nvmrc` pins 22.13.0 for CI; required by PDF.js, and Wrangler needs >= 22.12.0)
- npm (the project is pinned to the public npm registry via `.npmrc`)

### Getting started

```bash
npm install
npm run dev
```

`npm run dev` runs `scripts/prepare-ort-assets.mjs` first (`predev`), which builds the self-hosted ONNX Runtime Web files from the pinned `onnxruntime-web` package into `public/ai/ort/1.31.1/` (gitignored).

`npm ci` on Node 22.13 may print an `EBADENGINE` warning for `@cortex-js/compute-engine@0.209.0`, which declares `node >= 26.13.0` (pre-existing); installation and the build still succeed.

### Commands

| Command                                     | What it does                                                                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                               | Start the Vite dev server (prepares ORT assets first).                                                                                                                  |
| `npm run build`                             | Typecheck, build the app with Vite, build the service worker and verify the output (`prebuild` checks the sitemap and CSP, prepares ORT assets and verifies AI assets). |
| `npm run preview`                           | Serve the production build locally.                                                                                                                                     |
| `npm run typecheck`                         | Run `tsc --noEmit`.                                                                                                                                                     |
| `npm run lint`                              | Run ESLint over the app, scripts and tests.                                                                                                                             |
| `npm run lint:fix`                          | Run ESLint and apply safe fixes.                                                                                                                                        |
| `npm run format:check`                      | Check Prettier formatting without writing.                                                                                                                              |
| `npm run format`                            | Format files with Prettier.                                                                                                                                             |
| `npm run test`                              | Run the Vitest unit/integration suite once.                                                                                                                             |
| `npm run test:watch`                        | Run Vitest in watch mode.                                                                                                                                               |
| `npm run test:e2e`                          | Build first (`pretest:e2e`) and run Playwright end-to-end tests against `vite preview` on `http://127.0.0.1:4173` (system Chrome on macOS; bundled Chromium in CI).     |
| `npm run check:i18n`                        | Check that English/Chinese translation pairs are complete.                                                                                                              |
| `npm run check:sitemap`                     | Fail if `public/sitemap.xml` is out of date with the tool registry.                                                                                                     |
| `npm run check:csp`                         | Verify the CSP hashes and edge configuration against `index.html`, `public/_headers` and the Worker security headers.                                                   |
| `npm run verify`                            | Run the full local quality gate (lint, format check, i18n check, CSP check, sitemap check, typecheck, tests and build).                                                 |
| `npm run deploy`                            | Build first (`predeploy` runs `npm run build`), then deploy to Cloudflare Workers.                                                                                      |
| `node scripts/generate-sitemap.mjs`         | Regenerate `public/sitemap.xml` from the tool registry.                                                                                                                 |
| `node scripts/generate-sitemap.mjs --check` | Same check as `npm run check:sitemap`; runs on `prebuild`.                                                                                                              |
| `node scripts/fetch-ai-models.mjs`          | Re-fetch the pinned Real-ESRGAN ONNX weights from the hf-mirror.com mirror, verify their SHA-256 and split them into committed chunks (`--mirror`, `--force`).          |
| `node scripts/verify-ai-assets.mjs`         | Verify the committed model chunks and the generated ORT assets exist, are under 25 MiB and match their SHA-256 digests.                                                 |
| `node scripts/prepare-ort-assets.mjs`       | Regenerate the self-hosted ORT Web runtime files from `node_modules` (`--force` to rebuild).                                                                            |

### Type checking and formatting

- `npm run typecheck` runs `tsc --noEmit`. The `tsc` binary is TypeScript 7 (`@typescript/native7`); the `typescript` package is the TypeScript 6 API used by `typescript-eslint`, so both are installed side by side.
- Prettier uses single quotes, 100-column width, trailing commas and semicolons. `.prettierignore` excludes `index.html` (its inline JSON-LD hash is pinned in the CSP), `public/_headers`, `wrangler.jsonc`, `public/ai/`, `public/scripts/`, `public/sitemap.xml`, `package-lock.json`, `LICENSE.md` (kept verbatim) and `public/baidu_verify_*.html`; do not format those files.

### Tool registry, routes and sitemap

[`src/data/tools.json`](src/data/tools.json) is the single source of truth for tools: category, display index, route path, English/Chinese title, description, tags, featured flag and per-route SEO `metaDescription`. [`src/lib/tools.ts`](src/lib/tools.ts) types the registry and derives `INDEXABLE_PATHS`, `HOME_META`, `ABOUT_META` and `getRouteMeta(pathname)`, which is shared by the client (`usePageMeta`) and the Worker's static fallback HTML. [`src/routes.tsx`](src/routes.tsx) maps each registered tool route to a lazily loaded page, keeps the full-screen mind map route outside `SiteLayout`, and applies the legacy client redirects (`/index.html` → `/`, `/image-converter` → `/image?tab=convert`, `/image-cropper` → `/image?tab=crop`, and `/csv-json` / `/config-converter` → `/data-converter`).

When adding or changing a tool:

1. Update `src/data/tools.json` (and the page's own `usePageMeta` copy).
2. Add or update the lazy page import in `src/routes.tsx`.
3. Mention the tool in the Tools list above.
4. Run `node scripts/generate-sitemap.mjs` and `node scripts/generate-sitemap.mjs --check`.
5. If a route moves or is retired, add a legacy redirect in `src/routes.tsx`.

`src/lib/tools.test.ts` checks registry uniqueness, route coverage, redirect aliases, `getRouteMeta` coverage, sitemap sync, README/credit/license sync and README script/Node-requirement sync. `npm run check:sitemap` (also part of `prebuild`) fails the build if `public/sitemap.xml` drifts from the registry.

### AI assets

Model weights are committed under `public/ai/models/` as revisioned chunk files (each part is under 25 MiB), with the pinned SHA-256 digests and source repository revisions in `src/lib/superres/models.ts`, `src/lib/superres/modelAssets.json` and `public/ai/models/manifest.json`. `scripts/fetch-ai-models.mjs` re-downloads the exact revisions from the hf-mirror.com mirror by default (`--mirror` overrides; `--force` re-fetches when the committed files already match), verifies the full-file SHA-256 and re-splits them; `scripts/verify-ai-assets.mjs` runs on `prebuild` to assert every chunk exists, stays under 25 MiB and matches its digest. At runtime, model chunks are downloaded from `/ai/models/…`, verified part by part and as a full file, and cached in Cache Storage (`cantstop-ai-models-v2`); every cache read is verified again and corrupt entries are discarded.

ONNX Runtime Web 1.31.1 is not committed: `scripts/prepare-ort-assets.mjs` copies the WebGPU bundle and WASM loader from the pinned `onnxruntime-web` package, splits the WASM binary into parts of at most 16 MiB under `public/ai/ort/1.31.1/` (gitignored) and writes a manifest with sizes and SHA-256 digests; `predev` and `prebuild` run it automatically. The runtime worker fetches that local manifest, verifies the module, loader and every WASM part plus the reassembled WASM digest, sets `env.wasm.wasmBinary` and `env.wasm.wasmPaths` for the verified local runtime, and never contacts an external CDN.

### Quality checks and CI

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes to `main` and pull requests with the Node version from `.nvmrc`: `npm ci`, linting, i18n check, formatting check, CSP check, sitemap check, typecheck, unit tests, production build, Playwright end-to-end tests (bundled Chromium), a separate Worker/CSP end-to-end pass (`RUN_WORKER_E2E=1 npx playwright test e2e/worker.spec.ts`, against `wrangler dev`), a `wrangler deploy --dry-run`, and `npm audit --omit=dev --audit-level=high`. Run `npm run verify` locally before opening a pull request; the Worker pass is skipped by default so it never starts a second server accidentally.

`npm run build` finishes with `scripts/verify-build.mjs`, which checks the required `dist/` files, the generated service worker, local asset references and that no build file reaches the 25 MiB Workers asset limit, and re-runs `scripts/verify-csp.mjs --dist`. `scripts/verify-csp.mjs` also checks the inline-script hashes and edge configuration on `prebuild` and in CI.

For end-to-end tests, `npm run test:e2e` builds first and then runs Playwright against a production preview. Locally on macOS it reuses system Google Chrome; in CI it installs and uses bundled Chromium (set `PLAYWRIGHT_CHANNEL=chromium` locally to mirror CI, or `PLAYWRIGHT_CHANNEL=chrome` to force system Chrome).

## Deployment

Deployment targets **Cloudflare Workers** with Workers Static Assets only. `wrangler.jsonc` serves the built `dist/` assets and routes everything except `/assets/*` and `/ai/*` through the Worker: hashed build assets and the self-hosted AI runtime/model files are served asset-first with year-long immutable caching from `public/_headers` (the model manifest revalidates), while `src/worker.ts` handles the HTTPS redirect (loopback hosts are exempt for local development), `/index.html` and `/zh/index.html` redirects to the clean root (`/` or `/zh`), security headers/CSP, canonical URL and hreflang `Link` headers, route-specific fallback meta, and host-scoped `robots.txt` and sitemap responses. `public/_headers` also keeps `/index.html`, `/scripts/*` and `/site.webmanifest` revalidating and `/sw.js` no-store. There is no separate legacy static-hosting build target or `_redirects` file.

Local deployment:

```bash
npm run deploy
```

`predeploy` runs `npm run build` first, so a stale `dist/` cannot be deployed. On Cloudflare Workers Builds, use `npm run build` as the build command and `npx wrangler deploy` as the deploy command (or `npm run deploy` if you want the build repeated in the deploy step). `wrangler deploy --dry-run` works without Cloudflare credentials and is part of CI.

## Acknowledgements

This site is built with the following open-source projects. Thank you to their maintainers and contributors.

The same list is shown on the [About page](https://cantstop.win/about). Keep both in sync when adding a dependency.

### Runtime

- [React](https://react.dev/) — MIT
- [React Router](https://reactrouter.com/) — MIT
- [PDF.js](https://mozilla.github.io/pdf.js/) — Apache-2.0
- [pdf-lib](https://pdf-lib.js.org/) — MIT
- [pdf-lib-encrypt](https://github.com/bodnar777/pdf-lib-encrypt) — MIT
- [fflate](https://github.com/101arrowz/fflate) — MIT
- [YAML](https://eemeli.org/yaml/) — ISC
- [lossless-json](https://github.com/josdejong/lossless-json) — MIT
- [Papa Parse](https://www.papaparse.com/) — MIT
- [MathLive](https://mathlive.io/) — MIT
- [MathJax](https://www.mathjax.org/) — Apache-2.0
- [mathml2omml](https://github.com/fiduswriter/mathml2omml) — LGPL-3.0-or-later
- [Culori](https://culorijs.org/) — MIT
- [CortexJS Compute Engine](https://cortexjs.io/compute-engine/) — MIT
- [jSquash](https://github.com/jamsinclair/jSquash) — Apache-2.0
- [libheif-js](https://github.com/catdad-experiments/libheif-js) — LGPL-3.0
- [@noble/hashes](https://github.com/paulmillr/noble-hashes) — MIT
- [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) — MIT (1.31.1, self-hosted)

### Model weights

- [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) — BSD-3-Clause, Copyright (c) 2021, Xintao Wang
- [SkillSafe Real-ESRGAN x2plus ONNX](https://huggingface.co/skillsafe-ai/realesrgan-x2plus) — BSD-3-Clause (revision `8166b63ed4baafea3c2867a01050c6af919527d7`; SHA-256 verified)
- [SkillSafe Real-ESRGAN anime 6B ONNX](https://huggingface.co/skillsafe-ai/realesrgan-x4plus-anime-6b) — BSD-3-Clause (revision `c001be50fae1c7a2bae8b2b4dec5e6fcbdbcca96`; SHA-256 verified)

### Build & tooling

- [Vite](https://vite.dev/) — MIT
- [TypeScript](https://www.typescriptlang.org/) — Apache-2.0
- [Tailwind CSS](https://tailwindcss.com/) — MIT
- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react) — MIT
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) — MIT OR Apache-2.0

### Testing & quality

- [Vitest](https://vitest.dev/) — MIT
- [Testing Library](https://testing-library.com/) — MIT
- [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) — Apache-2.0
- [jsdom](https://github.com/jsdom/jsdom) — MIT
- [Playwright](https://playwright.dev/) — Apache-2.0
- [ESLint](https://eslint.org/) — MIT
- [Prettier](https://prettier.io/) — MIT

### Typefaces

- [Inter](https://rsms.me/inter/) — SIL OFL 1.1
- [Newsreader](https://github.com/productiontype/Newsreader) — SIL OFL 1.1
- [STIXGeneral](https://github.com/matplotlib/matplotlib/blob/v3.10.3/lib/matplotlib/mpl-data/fonts/ttf/LICENSE_STIX) — SIL OFL 1.1
- [DejaVu Sans](https://github.com/matplotlib/matplotlib/blob/v3.10.3/lib/matplotlib/mpl-data/fonts/ttf/LICENSE_DEJAVU) — Bitstream Vera / Arev
- [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — SIL OFL 1.1

The plot-specific STIXGeneral and DejaVu Sans files in `src/assets/fonts/plot/` come from Matplotlib 3.10.3, compressed as WOFF2 using FontTools without subsetting. Their license files accompany the fonts and are included with embedded fonts in SVG exports.

This list covers the main direct runtime, build and test dependencies, model weights and typefaces. Transitive dependencies and type-only packages remain under their own licenses.

## License

This project is released under the [PolyForm Noncommercial 1.0.0](LICENSE.md):

- You may view, modify and distribute the source
- **Commercial use is not permitted**
- Modified versions remain under the same license

This is a source-available, noncommercial license — not an OSI-approved open-source license.
