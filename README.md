# Cantstop Tools

[![CI](https://github.com/WillSat/cantstop-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/WillSat/cantstop-tools/actions/workflows/ci.yml)

一组在浏览器里安静运行图像工具。没有后端、没有上传、没有账号 —— 所有解码与编码都在本机完成，适合部署到 Cloudflare Workers（Static Assets）或 Cloudflare Pages。

当前包含第一个工具：**图片格式转换器**。

- 读取：HEIC / HEIF、AVIF、JPEG XL、PNG、WebP、JPG
- 导出：JPG、PNG、WebP、AVIF、JPEG XL
- 有损 / 无损明确区分；WebP、AVIF、JXL 同时支持两种模式
- 批量选择、拖拽、粘贴，统一进度，逐张下载或 ZIP 打包
- 保留透明通道（JPG 可指定填充背景色）
- 导出时剥离 EXIF / GPS 等元数据，颜色统一到 sRGB
- 浅色 / 深色主题、完整响应式布局

## 预览

| 首页 | 图片格式转换器 |
| --- | --- |
| ![首页](docs/screenshots/home.jpg) | ![图片格式转换器](docs/screenshots/converter.jpg) |

<p align="center">
  <img src="docs/screenshots/mobile.jpg" width="320" alt="移动端转换器界面" />
</p>

---

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck
npm run build      # 产物输出到 dist/
npm run preview    # 预览生产构建
```

要求 Node.js 20+（仓库附带 `.nvmrc`，GitHub Actions 中使用 Node 22 执行类型检查与生产构建）。

## 部署到 Cloudflare

项目同时兼容两种部署方式。推荐 **Workers Static Assets**（Cloudflare 当前推荐形态，也是 Workers Builds 使用的配置）。

### Workers Static Assets（推荐）

仓库根目录的 `wrangler.jsonc` 已经配置好静态资源与 SPA 回退：

```jsonc
"assets": {
  "directory": "./dist",
  "not_found_handling": "single-page-application"
}
```

在 Cloudflare Dashboard → **Workers & Pages** → 创建 / 导入 Git 仓库：

- **Build command**：`npm run build`
- **Deploy command**：`npx wrangler deploy`
- **Worker 名称**：需与 `wrangler.jsonc` 中的 `name` 一致（`cantstop-tools`）
- **Node version**：20 或更高（建议环境变量 `NODE_VERSION=22`）

> ⚠️ 不要在 Workers 下保留 `/* /index.html 200` 形式的 `_redirects`：Workers Static Assets 会以错误 `100324`（infinite loop）拒绝部署。SPA 回退由 `not_found_handling` 处理。

本地校验配置：

```bash
npm run build
npx wrangler deploy --dry-run
```

### Cloudflare Pages（旧版）

如果使用 Pages 而不是 Workers：

- **Build command**：`npm run build:pages`
- **Build output directory**：`dist`

`build:pages` 会额外生成 Pages 所需的 `dist/_redirects`（`/* /index.html 200`），而 Workers 构建保持不含该文件。

### 构建产物

`public/` 中的文件会原样进入 `dist/`：

| 文件 | 作用 |
| --- | --- |
| `_headers` | hash 资源一年缓存 + 基础安全响应头 |
| `robots.txt` / `site.webmanifest` | 抓取与 PWA |
| `og.png` / 图标 | 分享卡片与图标 |

WASM 编解码器按需加载，并带有内容哈希，缓存头为 `immutable`。首次使用某种格式时会下载对应的编码器（约 0.1–3.5 MB，gzip 后更小）。

## 架构

```
src/
├── components/
│   ├── converter/          # 工具页专属：文件选择、队列、设置、移动端操作栏
│   ├── layout/             # 站点框架：页头、页脚、布局
│   ├── ui/                 # 设计系统基础件：Button、ProgressBar、Toast
│   └── icons.tsx
├── hooks/
│   ├── useImageJobs.ts     # 任务队列状态机（探测 → 转换 → 结果）
│   ├── useTheme.ts
│   └── useSiteMeta.ts
├── lib/
│   ├── conversion/
│   │   ├── converter.worker.ts  # 解码 / 编码管线（WASM，按需 import）
│   │   ├── client.ts            # Worker 池 + 优先级队列
│   │   └── protocol.ts
│   ├── formats.ts          # 格式能力矩阵与文案
│   ├── preview.ts          # 主线程快速缩略图
│   ├── zip.ts              # fflate 打包
│   └── utils.ts
├── pages/                  # Home / Converter / 404
└── styles/global.css       # 设计 tokens、字体、动效、组件原语

scripts/pages-redirects.mjs # 仅 Pages 构建使用的 SPA 回退
wrangler.jsonc              # Workers Static Assets 配置（SPA 回退）
```

### 转换管线

1. **选择文件**：主线程用 `createImageBitmap` 快速生成缩略图与尺寸；HEIC / JXL 交给 Worker 解码。
2. **转换**：每个任务在 Worker 中「解码 → 编码」，进度按阶段回报（解码中 / 编码中）。
3. **并发**：Worker 池按设备核心数创建（1–3 个），转换任务优先于预览任务。
4. **导出**：结果以 Blob URL 持有，便于逐张下载；批量下载用 fflate 打成 ZIP。

编解码器（均为浏览器端 WASM）：

| 用途 | 库 |
| --- | --- |
| JPG | `@jsquash/jpeg`（MozJPEG） |
| PNG | `@jsquash/png`（OxiPNG） |
| WebP 编 / 解 | `@jsquash/webp`（libwebp） |
| AVIF 编 / 解 | `@jsquash/avif`（libavif） |
| JPEG XL 编 / 解 | `@jsquash/jxl`（libjxl） |
| HEIC / HEIF 解码 | `libheif-js`（libheif + libde265） |

### 格式能力

| 格式 | 读取 | 有损导出 | 无损导出 | 透明通道 |
| --- | :-: | :-: | :-: | :-: |
| HEIC / HEIF | ✓ | — | — | ✓ |
| AVIF | ✓ | ✓ | ✓ | ✓ |
| JPEG XL | ✓ | ✓ | ✓ | ✓ |
| PNG | ✓ | — | ✓ | ✓ |
| WebP | ✓ | ✓ | ✓ | ✓ |
| JPG | ✓ | ✓ | — | — |

## 已知限制

- **不能导出 HEIF / HEIC**：浏览器中没有可用的 HEVC 编码器。界面会明确标注「仅支持读取」，并建议使用 AVIF 作为同一 HEIF 容器的现代替代。
- **元数据不保留**：解码后仅保留像素，因此 EXIF、GPS、相机信息与 ICC 配置都会丢失；颜色统一到 sRGB。
- **动图**：GIF / 动态 WebP / 动态 HEIF 不在支持范围内。
- **尺寸上限**：没有硬性限制，但超大图片会受浏览器内存约束；失败时会在对应文件行给出说明。
- **兼容性**：需要较新的浏览器（支持 WebAssembly、OffscreenCanvas 与 module worker）。Chrome / Edge 109+、Safari 16.4+、Firefox 115+ 为推荐基线。

## 隐私

- 没有后端、没有分析脚本、没有第三方请求。
- 文件从不离开浏览器；刷新或关闭页面后，队列与结果即被释放。
- 字体、图片与 WASM 均为同源静态资源，部署后不会向外部发起请求。

## 字体与许可

- 字体：Inter、Newsreader、JetBrains Mono（SIL Open Font License），已自托管为 latin 子集。
- 编解码器均为开源实现：libavif（BSD）、libjxl（BSD-3）、libwebp（BSD）、MozJPEG（IJG/BSD）、OxiPNG（MIT）、libheif（LGPL-3.0）。`libheif-js` 以 WASM 形式按需加载；如需再分发，请遵循 LGPL-3.0 的相关要求。
- 站点视觉与示例图为本项目自制素材。

---

© 2026 Cantstop Tools
