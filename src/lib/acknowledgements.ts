/**
 * Direct open-source projects used by Cantstop Tools.
 *
 * Keep this list in sync with the Acknowledgements section in README.md.
 * When a new library, tool or typeface is added, add it to both places.
 */

export interface Credit {
  name: string;
  url: string;
  license: string;
  description: readonly [english: string, chinese: string];
}

export interface CreditGroup {
  id: string;
  title: readonly [english: string, chinese: string];
  items: readonly Credit[];
}

export const ACKNOWLEDGEMENTS: readonly CreditGroup[] = [
  {
    id: 'runtime',
    title: ['Runtime libraries', '运行时依赖'],
    items: [
      {
        name: 'React',
        url: 'https://react.dev/',
        license: 'MIT',
        description: ['UI runtime and component model.', 'UI 运行时与组件模型。'],
      },
      {
        name: 'React Router',
        url: 'https://reactrouter.com/',
        license: 'MIT',
        description: ['Client-side routing.', '客户端路由。'],
      },
      {
        name: 'PDF.js',
        url: 'https://mozilla.github.io/pdf.js/',
        license: 'Apache-2.0',
        description: [
          'PDF parsing, page rendering and encrypted-document preview.',
          'PDF 解析、页面渲染与加密文档预览。',
        ],
      },
      {
        name: 'pdf-lib',
        url: 'https://pdf-lib.js.org/',
        license: 'MIT',
        description: [
          'PDF page editing, metadata, image embedding and mind-map PDF export.',
          'PDF 页面编辑、元数据、图片嵌入与思维导图 PDF 导出。',
        ],
      },
      {
        name: 'pdf-lib-encrypt',
        url: 'https://github.com/bodnar777/pdf-lib-encrypt',
        license: 'MIT',
        description: ['AES-256 PDF password protection.', 'AES-256 PDF 密码保护。'],
      },
      {
        name: 'fflate',
        url: 'https://github.com/101arrowz/fflate',
        license: 'MIT',
        description: [
          'ZIP packaging for image, PDF-page and DOCX exports.',
          '图片、PDF 页面与 DOCX 导出的 ZIP 打包。',
        ],
      },
      {
        name: 'YAML',
        url: 'https://eemeli.org/yaml/',
        license: 'ISC',
        description: [
          'YAML parsing and serialization in the data converter.',
          '数据转换中的 YAML 解析与生成。',
        ],
      },
      {
        name: 'lossless-json',
        url: 'https://github.com/josdejong/lossless-json',
        license: 'MIT',
        description: [
          'Preserving large integers during data conversion.',
          '在数据转换中保留大整数精度。',
        ],
      },
      {
        name: 'Papa Parse',
        url: 'https://www.papaparse.com/',
        license: 'MIT',
        description: [
          'CSV parsing and serialization in the data converter.',
          '数据转换中的 CSV 解析与生成。',
        ],
      },
      {
        name: 'MathLive',
        url: 'https://mathlive.io/',
        license: 'MIT',
        description: [
          'Typeset formula input and math rendering for the calculator and LaTeX editor.',
          '计算器与 LaTeX 编辑器的公式排版输入与数学渲染。',
        ],
      },
      {
        name: 'CortexJS Compute Engine',
        url: 'https://cortexjs.io/compute-engine/',
        license: 'MIT',
        description: ['High-precision evaluation and equation solving.', '高精度求值与方程求解。'],
      },
      {
        name: 'MathJax',
        url: 'https://www.mathjax.org/',
        license: 'Apache-2.0',
        description: [
          'LaTeX typesetting, MathML conversion and standalone SVG export for formulas.',
          '公式的 LaTeX 排版、MathML 转换与独立 SVG 导出。',
        ],
      },
      {
        name: 'mathml2omml',
        url: 'https://github.com/fiduswriter/mathml2omml',
        license: 'LGPL-3.0-or-later',
        description: [
          'MathML to OMML conversion for editable Word equations.',
          '把 MathML 转换为 OMML，用于 Word 可编辑公式。',
        ],
      },
      {
        name: 'Culori',
        url: 'https://culorijs.org/',
        license: 'MIT',
        description: [
          'Color space conversion and palette calculations.',
          '颜色空间转换与配色计算。',
        ],
      },
      {
        name: 'jSquash',
        url: 'https://github.com/jamsinclair/jSquash',
        license: 'Apache-2.0',
        description: [
          'AVIF, JPEG, JPEG XL, PNG and WebP codecs via WebAssembly.',
          '基于 WebAssembly 的 AVIF、JPEG、JPEG XL、PNG 与 WebP 编解码。',
        ],
      },
      {
        name: 'libheif-js',
        url: 'https://github.com/catdad-experiments/libheif-js',
        license: 'LGPL-3.0',
        description: ['HEIC and HEIF decoding.', 'HEIC 与 HEIF 解码。'],
      },
      {
        name: '@noble/hashes',
        url: 'https://github.com/paulmillr/noble-hashes',
        license: 'MIT',
        description: [
          'Audited hashing primitives for the encoder and AI asset verification.',
          '经过审计的哈希实现，用于编码工具与 AI 资源校验。',
        ],
      },
      {
        name: 'ONNX Runtime Web',
        url: 'https://onnxruntime.ai/docs/tutorials/web/',
        license: 'MIT',
        description: [
          'Self-hosted ONNX Runtime Web 1.31.1 for local WebGPU inference with the Real-ESRGAN super-resolution models.',
          '自托管的 ONNX Runtime Web 1.31.1，为 Real-ESRGAN 超分辨率模型提供本地 WebGPU 推理。',
        ],
      },
    ],
  },
  {
    id: 'models',
    title: ['Model weights', '模型权重'],
    items: [
      {
        name: 'Real-ESRGAN',
        url: 'https://github.com/xinntao/Real-ESRGAN',
        license: 'BSD-3-Clause',
        description: [
          'RRDBNet super-resolution models for photos and anime; weights run locally in the browser. Copyright (c) 2021, Xintao Wang.',
          '用于照片与动漫的 RRDBNet 超分辨率模型，权重在浏览器本地运行。版权所有 (c) 2021, Xintao Wang。',
        ],
      },
      {
        name: 'SkillSafe Real-ESRGAN x2plus ONNX',
        url: 'https://huggingface.co/skillsafe-ai/realesrgan-x2plus',
        license: 'BSD-3-Clause',
        description: [
          'FP16 ONNX conversion of Real-ESRGAN x2plus for 2× photo upscaling. Self-hosted in split chunks and SHA-256 verified before use.',
          'Real-ESRGAN x2plus 的 FP16 ONNX 转换，用于照片 2× 放大。由本站分块自托管，并在使用前按 SHA-256 校验。',
        ],
      },
      {
        name: 'SkillSafe Real-ESRGAN anime 6B ONNX',
        url: 'https://huggingface.co/skillsafe-ai/realesrgan-x4plus-anime-6b',
        license: 'BSD-3-Clause',
        description: [
          'FP16 ONNX conversion of Real-ESRGAN anime 6B for 4× anime upscaling. Self-hosted and SHA-256 verified before use.',
          'Real-ESRGAN anime 6B 的 FP16 ONNX 转换，用于动漫 4× 放大。由本站自托管，并在使用前按 SHA-256 校验。',
        ],
      },
    ],
  },
  {
    id: 'build',
    title: ['Build & tooling', '构建与工具'],
    items: [
      {
        name: 'Vite',
        url: 'https://vite.dev/',
        license: 'MIT',
        description: ['Development server and production bundling.', '开发服务器与生产构建。'],
      },
      {
        name: 'TypeScript',
        url: 'https://www.typescriptlang.org/',
        license: 'Apache-2.0',
        description: ['Type checking and editor support.', '类型检查与编辑器支持。'],
      },
      {
        name: 'Tailwind CSS',
        url: 'https://tailwindcss.com/',
        license: 'MIT',
        description: ['Styling and design tokens.', '样式与设计变量。'],
      },
      {
        name: '@vitejs/plugin-react',
        url: 'https://github.com/vitejs/vite-plugin-react',
        license: 'MIT',
        description: ['React integration for Vite.', 'Vite 的 React 集成。'],
      },
      {
        name: 'Wrangler',
        url: 'https://developers.cloudflare.com/workers/wrangler/',
        license: 'MIT OR Apache-2.0',
        description: [
          'Cloudflare Workers build and deployment.',
          'Cloudflare Workers 构建与部署。',
        ],
      },
    ],
  },
  {
    id: 'testing',
    title: ['Testing & quality', '测试与质量'],
    items: [
      {
        name: 'Vitest',
        url: 'https://vitest.dev/',
        license: 'MIT',
        description: ['Unit and integration test runner.', '单元与集成测试运行器。'],
      },
      {
        name: 'Testing Library',
        url: 'https://testing-library.com/',
        license: 'MIT',
        description: ['DOM testing utilities for React components.', 'React 组件的 DOM 测试工具。'],
      },
      {
        name: 'fake-indexeddb',
        url: 'https://github.com/dumbmatter/fakeIndexedDB',
        license: 'Apache-2.0',
        description: [
          'In-memory IndexedDB for storage tests.',
          '用于存储测试的内存 IndexedDB 实现。',
        ],
      },
      {
        name: 'jsdom',
        url: 'https://github.com/jsdom/jsdom',
        license: 'MIT',
        description: [
          'DOM implementation for browser-like tests.',
          '为类浏览器测试提供 DOM 实现。',
        ],
      },
      {
        name: 'Playwright',
        url: 'https://playwright.dev/',
        license: 'Apache-2.0',
        description: ['End-to-end browser tests.', '端到端浏览器测试。'],
      },
      {
        name: 'ESLint',
        url: 'https://eslint.org/',
        license: 'MIT',
        description: ['Linting for TypeScript and React.', 'TypeScript 与 React 代码检查。'],
      },
      {
        name: 'Prettier',
        url: 'https://prettier.io/',
        license: 'MIT',
        description: ['Consistent code formatting.', '统一的代码格式化。'],
      },
    ],
  },
  {
    id: 'fonts',
    title: ['Typefaces', '字体'],
    items: [
      {
        name: 'Inter',
        url: 'https://rsms.me/inter/',
        license: 'SIL OFL 1.1',
        description: ['Sans-serif interface typeface.', '无衬线界面字体。'],
      },
      {
        name: 'Newsreader',
        url: 'https://github.com/productiontype/Newsreader',
        license: 'SIL OFL 1.1',
        description: ['Display and serif typeface.', '标题与衬线字体。'],
      },
      {
        name: 'STIXGeneral',
        url: 'https://github.com/matplotlib/matplotlib/blob/v3.10.3/lib/matplotlib/mpl-data/fonts/ttf/LICENSE_STIX',
        license: 'SIL OFL 1.1',
        description: ['Scientific serif plot typeface.', '科研绘图衬线字体。'],
      },
      {
        name: 'DejaVu Sans',
        url: 'https://github.com/matplotlib/matplotlib/blob/v3.10.3/lib/matplotlib/mpl-data/fonts/ttf/LICENSE_DEJAVU',
        license: 'Bitstream Vera / Arev',
        description: ['Sans-serif plot typeface.', '科研绘图无衬线字体。'],
      },
      {
        name: 'JetBrains Mono',
        url: 'https://www.jetbrains.com/lp/mono/',
        license: 'SIL OFL 1.1',
        description: ['Monospace typeface.', '等宽字体。'],
      },
    ],
  },
];
