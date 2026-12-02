import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons';
import { CharacterSphere } from '../components/home/CharacterSphere';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';

type Copy = readonly [english: string, chinese: string];

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <CharacterSphere />
      </div>

      <div className="container-page relative z-10 pb-14 pt-12 sm:pt-16 lg:pb-20 lg:pt-20">
        <h1
          className="display max-w-[780px] text-[clamp(2.55rem,7vw,4.8rem)] text-ink animate-rise"
          style={{ animationDelay: '60ms' }}
        >
          {t('Tools,', '把工具，')}
          <br />
          {t('kept in the browser.', '留在浏览器里。')}
        </h1>
      </div>
    </section>
  );
}

const toolGroups: Array<{ category: Copy; tools: Array<{ index: string; to: string; title: Copy; description: Copy; tags: Copy[] }> }> = [
  {
    category: ['Image', '图像'],
    tools: [
      {
        index: '01',
        to: '/image-converter',
        title: ['Image Converter', '图片格式转换器'],
        description: [
          'Batch convert between HEIC, AVIF, JXL, PNG, WebP and JPG.',
          '在 HEIC、AVIF、JXL、PNG、WebP 与 JPG 之间批量转换。',
        ],
        tags: [
          ['Batch', '批量'],
          ['Lossy / lossless', '有损 / 无损'],
          ['Alpha', '透明通道'],
        ],
      },
      {
        index: '02',
        to: '/image-cropper',
        title: ['Image Cropper', '图片裁剪'],
        description: [
          'Correct perspective or crop to an exact size.',
          '校正透视，或裁成想要的尺寸。',
        ],
        tags: [
          ['Ratio', '比例'],
          ['Pixels', '像素'],
          ['Calibrate', '校准'],
        ],
      },
    ],
  },
  {
    category: ['Audio', '音频'],
    tools: [
      {
        index: '03',
        to: '/spectrogram',
        title: ['Live Spectrogram', '实时声谱图'],
        description: [
          'Real-time spectrum, peak hold and a scrolling spectrogram.',
          '实时频谱、峰值保持与滚动声谱图。',
        ],
        tags: [
          ['Live', '实时'],
          ['FFT', 'FFT'],
          ['Peaks', '峰值'],
        ],
      },
      {
        index: '04',
        to: '/metronome',
        title: ['Metronome', '节拍器'],
        description: [
          'BPM or seconds per beat, with three preset sounds.',
          'BPM 或秒 / 拍，三种预设音效。',
        ],
        tags: [
          ['BPM', 'BPM'],
          ['Seconds / beat', '秒 / 拍'],
          ['Sounds', '音效'],
        ],
      },
    ],
  },
  {
    category: ['Text & Time', '文本与时间'],
    tools: [
      {
        index: '05',
        to: '/encoder',
        title: ['Encode & Encrypt', '编码与加密'],
        description: [
          'Base64, hashing and AES encryption.',
          'Base64、哈希与 AES 加解密。',
        ],
        tags: [
          ['Base64', 'Base64'],
          ['Hash', '哈希'],
          ['AES', 'AES'],
        ],
      },
      {
        index: '06',
        to: '/timestamp',
        title: ['Timestamp Converter', '时间戳转换'],
        description: [
          'Convert Unix timestamps to standard date formats.',
          'Unix 时间戳与标准日期格式互转。',
        ],
        tags: [
          ['Seconds / ms', '秒 / 毫秒'],
          ['ISO 8601', 'ISO 8601'],
          ['Local time', '本地时间'],
        ],
      },
      {
        index: '07',
        to: '/symbols',
        title: ['Special Symbols', '特殊符号大全'],
        description: [
          'Browse Unicode symbols by category and copy in one click.',
          '分类浏览 Unicode 符号并一键复制。',
        ],
        tags: [
          ['Unicode', 'Unicode'],
          ['Categories', '分类'],
          ['Copy', '复制'],
        ],
      },
      {
        index: '08',
        to: '/regex',
        title: ['Regex Tester', '正则表达式'],
        description: [
          'Worker-based matching with highlights and capture groups.',
          '后台线程匹配，高亮结果与捕获组。',
        ],
        tags: [
          ['Worker', 'Worker'],
          ['Highlight', '高亮'],
          ['Groups', '捕获组'],
        ],
      },
      {
        index: '09',
        to: '/fancy-text',
        title: ['Fancy Text Generator', '特殊字体生成器'],
        description: [
          'Turn plain letters into Unicode math, script and styled alphabets.',
          '把普通字母转换成 Unicode 数学字母、手写体等特殊字体。',
        ],
        tags: [
          ['Unicode', 'Unicode'],
          ['Alphabets', '字母样式'],
          ['Copy', '复制'],
        ],
      },
    ],
  },
  {
    category: ['Calculation & Data', '计算与数据'],
    tools: [
      {
        index: '10',
        to: '/chmod',
        title: ['Chmod Calculator', 'Chmod 权限计算器'],
        description: [
          'Translate Unix file permissions between octal, symbolic and checkboxes.',
          '在八进制、符号权限与勾选项之间换算 Unix 文件权限。',
        ],
        tags: [
          ['Octal', '八进制'],
          ['rwx', 'rwx'],
          ['Unix', 'Unix'],
        ],
      },
      {
        index: '11',
        to: '/base-converter',
        title: ['Base Converter', '进制转换'],
        description: [
          'Convert exactly between binary, octal, decimal, hex and base 24.',
          '在二进制、八进制、十进制、十六进制与二十四进制之间精确转换。',
        ],
        tags: [
          ['BigInt', 'BigInt'],
          ['2 / 8 / 10 / 16', '2 / 8 / 10 / 16'],
          ['Base 24', '24 进制'],
        ],
      },
      {
        index: '12',
        to: '/csv-json',
        title: ['CSV ↔ JSON', 'CSV / JSON 转换'],
        description: [
          'Convert delimited tables to JSON and JSON back to clean CSV.',
          '把表格数据转换为 JSON，或把 JSON 转回规范的 CSV。',
        ],
        tags: [
          ['CSV', 'CSV'],
          ['JSON', 'JSON'],
          ['RFC 4180', 'RFC 4180'],
        ],
      },
      {
        index: '13',
        to: '/calculator',
        title: ['Advanced Calculator', '高级计算器'],
        description: [
          'Edit typeset formulas, evaluate at high precision and solve equations.',
          '直接编辑公式，高精度求值并求解方程。',
        ],
        tags: [
          ['Formula', '公式'],
          ['Precision', '高精度'],
          ['Solve', '解方程'],
        ],
      },
    ],
  },
];

function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-14 lg:py-20">
        <h2 className="display text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">{t('Tools', '工具')}</h2>

        <div className="mt-8 grid gap-8 sm:grid-cols-2 xl:grid-cols-4 xl:gap-x-6">
          {toolGroups.map((group) => (
            <section key={group.category[0]}>
              <div className="flex items-baseline justify-between border-b border-line pb-3">
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-ink">
                  {t(group.category[0], group.category[1])}
                </h3>
                <span className="mono-label">{String(group.tools.length).padStart(2, '0')}</span>
              </div>
              <div className="mt-3 grid gap-3">
                {group.tools.map((tool) => (
                  <Link
                    key={tool.to}
                    to={tool.to}
                    className="group flex items-start gap-4 rounded-2xl border border-line bg-surface p-4 shadow-panel transition-colors duration-300 hover:border-line-strong sm:p-5"
                  >
                    <span className="mono-label mt-1 w-6 shrink-0">{tool.index}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="text-[16px] font-medium tracking-[-0.025em] text-ink">
                          {t(tool.title[0], tool.title[1])}
                        </h4>
                        <ArrowRightIcon
                          size={15}
                          className="mt-1 shrink-0 text-faint transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                        {t(tool.description[0], tool.description[1])}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {tool.tags.map((tag) => (
                          <span
                            key={tag[0]}
                            className="rounded-full border border-line bg-raised px-2 py-0.5 font-mono text-[9.5px] tracking-[0.03em] text-muted"
                          >
                            {t(tag[0], tag[1])}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  usePageMeta(
    t('Cantstop Tools · Browser-native toolbox', 'Cantstop Tools · 浏览器本地工具箱'),
    t(
      'A browser-native toolbox for image conversion and cropping, live spectrograms, metronome, encoding and encryption, timestamp conversion, Unicode symbols, regex testing, chmod permissions, fancy text, number base conversion, CSV and JSON conversion and an advanced calculator. No uploads; everything runs locally.',
      '浏览器本地工具箱：图片格式转换、图片裁剪、实时声谱图、节拍器、编码与加密、时间戳转换、特殊符号大全、正则表达式测试、Chmod 权限计算、特殊字体、进制转换、CSV / JSON 转换与高级计算器。无需上传，所有处理都在本地完成。',
    ),
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
