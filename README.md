# Cantstop Tools

[cantstop.win](https://cantstop.win)

A browser-native toolbox. No backend, no uploads, no account — everything runs locally.

The interface defaults to English. It automatically switches to Chinese when the browser prefers Chinese; use the `EN / 中文` control in the header to override and remember the choice.

## Offline

The production build registers a service worker. The app shell and any tool you open are cached for later offline use. The footer's **Offline cache** menu shows storage usage, install/update controls and can clear the cache. A tool you have never opened needs a network connection once.

## Tools

- **Image Studio** — crop by ratio, pixels or perspective, build edge-aligned collages with proportional image scaling and a transparent background, split a square selection into 2 × 2 or 3 × 3 grids, then batch convert between HEIC, AVIF, JPEG XL, PNG, WebP and JPG with lossy or lossless output. Edits flow into one final export step, with lossless PNG as the default.
- **AI Super Resolution** — upscale photos 2× and anime 4× locally with Real-ESRGAN, with Real-ESRGAN. ONNX models download on first use, are cached in the browser, and never leave the device; inference runs on WebGPU.
- **PDF Toolkit** — view metadata, add or remove pages, rotate, mirror and black-and-white pages, convert between PDF and images, and add or remove AES-256 passwords.
- **Live Spectrogram** — real-time spectrum from microphone or audio files, with peak hold, peak labels and a scrolling spectrogram.
- **Metronome** — BPM or seconds per beat, with three preset sounds.
- **Encode & Encrypt** — Base64 / URL / Hex, MD5 / SHA hashing and AES-256-GCM.
- **Timestamp Converter** — convert Unix timestamps to ISO 8601, local time, RFC 2822 and more.
- **Special Symbols** — 26 categories of Unicode symbols, browsable and one-click copyable.
- **Regex Tester** — worker-based matching with editable test copy, flags, highlighting and capture groups.
- **Fancy Text Generator** — convert letters into Unicode mathematical, script, fraktur, double-struck and other alphabets.
- **Chmod Calculator** — translate Unix file permissions between octal, symbolic notation and permission checkboxes.
- **Base Converter** — exact BigInt conversion between binary, octal, decimal, hexadecimal and base 24.
- **Advanced Calculator** — typeset formula editing, exact and high-precision evaluation, and equation solving.
- **LaTeX Formula Renderer** — compose formulas visually or in LaTeX, preview them live and export transparent SVG vector images.
- **Color Tool** — visual color workspace with 8-format conversion, hue-wheel position, and same-hue, complementary, split-complementary, triadic and square palettes.
- **Mind Map** — page-per-root mind maps with automatic single-chain expansion, one focused branch page, tiered shared-node columns, autosave, image/PDF export, and JSON import/export.
- **Crontab Calculator** — preview the next runs of a cron expression in your local time zone.
- **Data Format Converter** — convert between CSV, JSON, YAML and Java properties, with upload, paste, copy and download.
- **Reaction Time Test** — multi-round visual reaction timing with false-start detection and fastest / slowest / average results.
- **Schulte Table** — shuffled number-grid attention test with 3×3–6×6 grids, a timer, mistake tracking and pass / excellent reference times.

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
- [Papa Parse](https://www.papaparse.com/) — MIT
- [MathLive](https://mathlive.io/) — MIT
- [MathJax](https://www.mathjax.org/) — Apache-2.0
- [mathml2omml](https://github.com/fiduswriter/mathml2omml) — LGPL-3.0-or-later
- [Culori](https://culorijs.org/) — MIT
- [CortexJS Compute Engine](https://cortexjs.io/compute-engine/) — MIT
- [jSquash](https://github.com/jamsinclair/jSquash) — Apache-2.0
- [libheif-js](https://github.com/catdad-experiments/libheif-js) — LGPL-3.0
- [@noble/hashes](https://github.com/paulmillr/noble-hashes) — MIT
- [ONNX Runtime Web](https://onnxruntime.ai/docs/tutorials/web/) — MIT

### Model weights

- [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) — BSD-3-Clause, Copyright (c) 2021, Xintao Wang
- [SkillSafe Real-ESRGAN ONNX](https://huggingface.co/skillsafe-ai/realesrgan-x2plus) — BSD-3-Clause

### Build & tooling

- [Vite](https://vite.dev/) — MIT
- [TypeScript](https://www.typescriptlang.org/) — Apache-2.0
- [Tailwind CSS](https://tailwindcss.com/) — MIT
- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react) — MIT
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) — MIT OR Apache-2.0

### Typefaces

- [Inter](https://rsms.me/inter/) — SIL OFL 1.1
- [Newsreader](https://github.com/productiontype/Newsreader) — SIL OFL 1.1
- [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — SIL OFL 1.1

This list covers direct dependencies, model weights and typefaces. Transitive dependencies remain under their own licenses.

## License

This project is released under the [PolyForm Noncommercial 1.0.0](LICENSE.md):

- You may view, modify and distribute the source
- **Commercial use is not permitted**
- Modified versions remain under the same license

This is a source-available, noncommercial license — not an OSI-approved open-source license.
