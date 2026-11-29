# Cantstop Tools

[![CI](https://github.com/WillSat/cantstop-tools/actions/workflows/ci.yml/badge.svg)](https://github.com/WillSat/cantstop-tools/actions/workflows/ci.yml)

一组在浏览器里安静运行的工具。没有后端、没有上传、没有账号 —— 所有处理都在本机完成，适合部署到 Cloudflare Workers（Static Assets）或 Cloudflare Pages。

当前包含六个工具：

- **图像 · 图片格式转换器** — 读取 HEIC / HEIF、AVIF、JPEG XL、PNG、WebP、JPG，导出 JPG、PNG、WebP、AVIF、JPEG XL。有损 / 无损明确区分，支持批量、透明通道与 ZIP 打包。
- **图像 · 图片裁剪** — 固定比例、自定义比例、按像素精确裁剪，以及四点透视校正。可导出 JPG / PNG / WebP。
- **音频 · 实时声谱图** — 麦克风实时频谱、峰值保持、峰值标注与滚动声谱图；支持导入音频与 canvas 截图导出。
- **音频 · 节拍器** — BPM 或秒 / 拍两种速度单位，三种预设音效；使用 Web Audio 预排程，空格键可开始 / 停止。
- **文本与时间 · 编码与加密** — Base64 / URL / Hex 编解码，MD5 / SHA-1 / SHA-256 / SHA-512 哈希，AES-256-GCM 加解密；支持文本与图片输入。
- **文本与时间 · 时间戳转换** — Unix 秒 / 毫秒与 ISO 8601、本地时间、RFC 2822 等标准格式互相转换，支持获取当前时间。

工具箱会继续加入其他类型的工具；顶栏只保留工具入口，首页按类别分组展示工具。

工具共享响应式布局与一致的卡片语言；图像工具支持拖拽、点击或粘贴导入，实时声谱图使用独立的深色控制台。图像导出会剥离 EXIF / GPS 等元数据，颜色统一到 sRGB。

视觉与交互偏好记录在 [DESIGN.md](DESIGN.md)：移动端不使用吸顶 / 吸底悬浮条，主要操作留在正常文档流中；复杂工具使用「工作区 + 设置」布局，纯转换工具使用单卡左右分栏。

## 预览

| 首页 | 图片格式转换器 |
| --- | --- |
| ![首页](docs/screenshots/home.jpg) | ![图片格式转换器](docs/screenshots/converter.jpg) |
| **图片裁剪** | **编码与加密** |
| ![图片裁剪](docs/screenshots/cropper.jpg) | ![编码与加密](docs/screenshots/encoder.jpg) |
| **时间戳转换** | **实时声谱图** |
| ![时间戳转换](docs/screenshots/timestamp.jpg) | ![实时声谱图](docs/screenshots/spectrogram.jpg) |

<p align="center">
  <img src="docs/screenshots/metronome.jpg" width="760" alt="节拍器界面" />
</p>

<p align="center">
  <img src="docs/screenshots/mobile.jpg" width="320" alt="移动端图片裁剪界面" />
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

仓库根目录的 `wrangler.jsonc` 已配置一个小型 Worker 包装静态资源：

```jsonc
"main": "./src/worker.ts",
"assets": {
  "directory": "./dist",
  "binding": "ASSETS",
  "not_found_handling": "single-page-application",
  "run_worker_first": true
}
```

Worker 负责两件事：把请求交给静态资源，以及根据请求 hostname 添加 canonical / 索引响应头。`run_worker_first` 让首页 HTML 也经过 Worker，否则静态资源会绕过 Worker 直接返回。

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

### SEO 与域名

站点 canonical origin 固定为 `https://cantstop.win`，定义在 `src/lib/site.ts`。

- 主域：`robots.txt` 允许抓取并指向 sitemap；已知工具页的 HTML 响应带 `X-Robots-Tag: index, follow` 与 `Link: <https://cantstop.win/...>; rel="canonical"`。页面同时输出 canonical、Open Graph 与 JSON-LD；未知路径与 404 会返回 noindex。
- 其他 host（`*.workers.dev`、预览地址、任何二级域名，包括 `www`）：Worker 返回 `robots.txt: Disallow: /`，所有响应带 `X-Robots-Tag: noindex, nofollow, noarchive`，canonical 仍指向主域；前端也会在非主域写入 `noindex` meta 作为兜底。
- 如果以后更换域名，需要同步修改 `src/lib/site.ts`、`index.html`、`public/robots.txt`、`public/sitemap.xml`。
- 这套规则只对「由本 Worker 提供服务」的 host 生效；如果二级域名部署在别处，需要在该 host 自己的 `robots.txt` 或 Cloudflare 配置中禁止抓取。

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
| `robots.txt` / `sitemap.xml` / `site.webmanifest` | 抓取、索引与 PWA |
| `og.png` / 图标 | 分享卡片与图标 |

WASM 编解码器按需加载，并带有内容哈希，缓存头为 `immutable`。首次使用某种格式时会下载对应的编码器（约 0.1–3.5 MB，gzip 后更小）。

## 架构

```
src/
├── components/
│   ├── common/             # FileDropzone、ToolPageHeader（部分工具共用）
│   ├── converter/          # 转换器：文件队列、导出设置
│   ├── cropper/            # 裁剪器：交互画布、裁剪设置、校正预览
│   ├── encoder/            # 编码与加密：输入、操作面板、输出
│   ├── timestamp/          # 时间戳：输入与结果
│   ├── spectrogram/        # 实时声谱图：工具栏、状态栏、设置
│   ├── metronome/          # 节拍器：速度、单位、音效
│   ├── layout/             # 页头、页脚、站点布局
│   ├── ui/                 # Button、IconButton、ProgressBar、Toast
│   └── icons.tsx
├── hooks/
│   ├── useImageJobs.ts     # 转换任务状态机（探测 → 转换 → 结果）
│   ├── useImageCropper.ts  # 裁剪状态、比例/像素/校准模式与导出
│   ├── useEncoder.ts       # 编码 / 哈希 / AES 状态与结果
│   ├── useTimestamp.ts     # 时间戳解析、格式化与当前时间
│   ├── useSpectrogram.ts   # 实时声谱图引擎与 React 状态
│   ├── useMetronome.ts     # 节拍器预排程、音效与速度状态
│   ├── useTheme.ts
│   └── useSiteMeta.ts
├── lib/
│   ├── conversion/
│   │   ├── converter.worker.ts  # 转换任务：解码 → 编码
│   │   ├── client.ts            # Worker 池 + 优先级队列
│   │   └── protocol.ts
│   ├── crop/
│   │   ├── worker.ts            # 高分辨率裁剪 / 透视采样 / 编码
│   │   ├── client.ts            # 裁剪 Worker 客户端
│   │   ├── geometry.ts          # 比例拟合、四边形校验、单应变换、双线性采样
│   │   ├── presets.ts           # 比例预设、导出格式
│   │   └── protocol.ts
│   ├── encoding/
│   │   ├── bytes.ts             # UTF-8 / Base64 / Hex、图片签名检测
│   │   ├── hashes.ts            # MD5、SHA-1/256/512
│   │   ├── aes.ts               # AES-256-GCM + PBKDF2
│   │   └── operations.ts        # 操作列表与方向
│   ├── time/
│   │   └── timestamp.ts         # 时间戳 / 日期解析、格式与本地时区
│   ├── audio/
│   │   ├── SpectrogramEngine.ts # Web Audio 分析、绘制、麦克风 / 文件
│   │   ├── spectrum.ts          # FFT bin 映射、峰值检测、colormap
│   │   └── metronome.ts         # BPM / 秒换算、音效预设
│   ├── image/
│   │   ├── decode.ts            # 统一解码（HEIC / JXL / 浏览器原生）
│   │   └── encode.ts            # 统一编码（JPG / PNG / WebP / AVIF / JXL）
│   ├── formats.ts               # 格式能力与默认值
│   ├── site.ts                  # 站点 origin、canonical host、路径
│   ├── clipboard.ts             # 复制文本（带回退）
│   ├── preview.ts               # 主线程快速缩略图
│   ├── zip.ts                   # fflate 打包
│   └── utils.ts
├── worker.ts                    # Cloudflare Worker：静态资源 + SEO 响应头
├── pages/                       # Home / Converter / Cropper / Encoder / Timestamp / Spectrogram / Metronome / 404
└── styles/global.css            # 设计 tokens、字体、动效、组件原语

scripts/pages-redirects.mjs      # 仅 Pages 构建使用的 SPA 回退
wrangler.jsonc                   # Workers 配置（Worker + Static Assets）
public/robots.txt                # 主域允许抓取（Pages 回退）
public/sitemap.xml               # 主域页面列表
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
| MD5 / SHA-1 / SHA-256 / SHA-512 | `@noble/hashes` |
| AES-256-GCM | Web Crypto API（浏览器原生） |

### 裁剪管线

1. **预览**：Worker 解码一次原图，缓存完整像素，并返回最长边 1800px 的 WebP 预览。HEIC / JXL 与普通格式走同一套解码逻辑。
2. **交互**：裁剪框与四角坐标都以归一化值保存；比例模式、像素模式锁定宽高比，校准模式自由拖动四个角。全程无网络请求。
3. **导出**：普通裁剪通过 Canvas 从原始像素重新采样到目标尺寸；透视校正使用单应变换 + 双线性采样把四边形拉直。随后选择 JPG / PNG / WebP 编码并自动下载。
4. **输出尺寸**：比例模式等于裁剪区域原始像素；像素模式严格等于输入数值；校准模式根据四边形边长自动计算。

### 编码与加密

- 文本模式：Base64 / URL / Hex 双向转换、MD5 / SHA 哈希、AES-256-GCM 加解密。
- 图片模式：图片转 Data URL、图片哈希；解码 Base64 / Hex 时若检测到图片，会直接预览并可下载。
- AES 使用 PBKDF2-SHA256（210,000 次）派生密钥，输出格式为 `v1.salt.iv.ciphertext`；密码、明文、密文均不离开浏览器。
- 所有哈希基于 `@noble/hashes`，输出小写十六进制。

### 实时声谱图

- 使用浏览器原生 Web Audio `AnalyserNode`，无额外 FFT / 绘图依赖；FFT 大小 2048–16384，平滑系数可调。
- 频谱与声谱图共用对数频率映射：每个像素先反算出频率，再换算成小数 FFT bin，并在相邻 bin 间插值。
- 峰值检测在 FFT bin 上做局部极大值筛选，约束最小频率间距（1/12 倍频程），再按 dB 取前 3–5 个；标签会自动避让。
- 实时声谱图使用独立离屏画布保存滚动历史，按 15 行/秒更新，最多保留 60 秒；颜色为 magma / inferno 风格的紫 → 橙 → 亮黄 LUT。
- 麦克风分析使用静音回放以避免啸叫；导入音频可播放、暂停和拖动进度；不提供录音，只做实时可视化与截图保存。
- 截图直接调用 canvas `toBlob()` 导出 PNG。

### 节拍器

- BPM 与「秒 / 拍」两种单位互相切换，内部统一以每拍秒数保存，切换时不会改变实际速度。
- 速度范围 20–300 BPM，对应 0.20–3.00 秒 / 拍；支持直接输入、滑杆与空格键开始 / 停止。
- 三种音效均由 Web Audio 实时合成，无额外音频资源：木质、清脆、电子；点击音效会试听。
- 使用 `AudioContext` 时间轴 + 25ms 调度器 + 100ms 预排程，避免 `setInterval` 直接触发声音带来的抖动；界面脉冲与下一拍时间对齐。

### 时间戳转换

- 输入 Unix 时间戳（秒 / 毫秒）或日期文本，即时输出 Unix 秒、Unix 毫秒、ISO 8601、本地时间与 RFC 2822。
- 日期文本支持 ISO 8601、`YYYY-MM-DD HH:mm:ss`、中文日期、RFC 2822；没有时区的输入按浏览器本地时区解析。
- 输入面板的「当前」会写入此刻的时间戳或本地时间文本；页面打开时默认就是当前时间。
- 范围限制在 1–9999 年；时间戳支持负数与小数秒。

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
- **裁剪为单张**：裁剪工具一次处理一张图片；需要批量尺寸调整时，适合后续单独的工具。
- **透视校正**：采样使用双线性插值，输出是重采样后的像素；校准模式不提供旋转 / 翻转。
- **哈希不是加密**：MD5 / SHA-1 仅适合校验；需要保密时使用 AES 加密。
- **AES 密码不可找回**：密码不存储，忘记密码后无法解密；输出格式为 `v1.salt.iv.ciphertext`，仅本工具可直接解密。
- **编码工具**：文本按 UTF-8 处理；图片模式仅提供 Base64 与哈希操作。
- **时间戳**：无时区的日期按浏览器本地时区解析；输出同时给出本地时区偏移与 UTC/RFC 2822，跨时区分享时优先使用 ISO 8601。
- **实时声谱图**：数值是 dBFS（相对满量程），不是 SPL；麦克风需要 HTTPS 或 localhost 与权限；频率上限受采样率 Nyquist 限制；导入音频按实时播放分析，不做离线加速；不提供录音文件。
- **节拍器**：依赖 Web Audio；浏览器后台标签页可能被节流，长时间后台运行建议保持页面在前台。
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
