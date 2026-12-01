import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons';
import { CharacterSphere } from '../components/home/CharacterSphere';
import { usePageMeta } from '../hooks/useSiteMeta';

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="container-page relative pb-14 pt-12 sm:pt-16 lg:pb-20 lg:pt-20">
        <div className="relative z-10">
          <span className="eyebrow animate-rise">浏览器本地工具箱</span>
          <div className="mt-6">
            <h1
              className="display max-w-[780px] text-[clamp(2.55rem,7vw,4.8rem)] text-ink animate-rise"
              style={{ animationDelay: '60ms' }}
            >
              把工具，
              <br />
              留在浏览器里。
            </h1>
          </div>
        </div>

        <div
          className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 lg:block"
          style={{ width: 'clamp(300px, 26vw, 360px)', height: 'clamp(300px, 26vw, 360px)' }}
          aria-hidden="true"
        >
          <CharacterSphere />
        </div>
      </div>
    </section>
  );
}

const toolGroups = [
  {
    category: '图像',
    tools: [
      {
        index: '01',
        to: '/image-converter',
        title: '图片格式转换器',
        description: '在 HEIC、AVIF、JXL、PNG、WebP 与 JPG 之间批量转换。',
        tags: ['批量', '有损 / 无损', '透明通道'],
      },
      {
        index: '02',
        to: '/image-cropper',
        title: '图片裁剪',
        description: '校正透视，或裁成想要的尺寸。',
        tags: ['比例', '像素', '校准'],
      },
    ],
  },
  {
    category: '音频',
    tools: [
      {
        index: '03',
        to: '/spectrogram',
        title: '实时声谱图',
        description: '实时频谱、峰值保持与滚动声谱图。',
        tags: ['实时', 'FFT', '峰值'],
      },
      {
        index: '04',
        to: '/metronome',
        title: '节拍器',
        description: 'BPM 或秒 / 拍，三种预设音效。',
        tags: ['BPM', '秒 / 拍', '音效'],
      },
    ],
  },
  {
    category: '文本与时间',
    tools: [
      {
        index: '05',
        to: '/encoder',
        title: '编码与加密',
        description: 'Base64、哈希与 AES 加解密。',
        tags: ['Base64', '哈希', 'AES'],
      },
      {
        index: '06',
        to: '/timestamp',
        title: '时间戳转换',
        description: 'Unix 时间戳与标准日期格式互转。',
        tags: ['秒 / 毫秒', 'ISO 8601', '本地时间'],
      },
      {
        index: '07',
        to: '/symbols',
        title: '特殊符号大全',
        description: '分类浏览 Unicode 符号并一键复制。',
        tags: ['Unicode', '分类', '复制'],
      },
      {
        index: '08',
        to: '/regex',
        title: '正则表达式',
        description: '后台线程匹配，高亮结果与捕获组。',
        tags: ['Worker', '高亮', '捕获组'],
      },
    ],
  },
];

function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-14 lg:py-20">
        <h2 className="display text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">工具</h2>

        <div className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-6">
          {toolGroups.map((group) => (
            <section key={group.category}>
              <div className="flex items-baseline justify-between border-b border-line pb-3">
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-ink">
                  {group.category}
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
                          {tool.title}
                        </h4>
                        <ArrowRightIcon
                          size={15}
                          className="mt-1 shrink-0 text-faint transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-ink"
                        />
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                        {tool.description}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {tool.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-line bg-raised px-2 py-0.5 font-mono text-[9.5px] tracking-[0.03em] text-muted"
                          >
                            {tag}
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
    'Cantstop Tools · 浏览器本地工具箱',
    '浏览器本地工具箱：图片格式转换、图片裁剪、实时声谱图、节拍器、编码与加密、时间戳转换、特殊符号大全、正则表达式测试。无需上传，所有处理都在本地完成。',
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
