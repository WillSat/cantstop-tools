import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons';
import { usePageMeta } from '../hooks/useSiteMeta';

function SpecimenCard() {
  return (
    <div className="relative mx-auto w-full max-w-[420px]">
      <div
        className="animate-rise relative aspect-[4/5] overflow-hidden rounded-[26px] border border-line bg-sunken shadow-float"
        style={{ animationDelay: '140ms' }}
      >
        <img
          src="/images/specimen.webp"
          alt="暖色背景上的抽象几何构图"
          className="h-full w-full object-cover"
          width={1200}
          height={1500}
          fetchPriority="high"
        />
        <div className="absolute left-4 top-4 rounded-full border border-white/25 bg-ink/45 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-white backdrop-blur-md">
          Local
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-5 pb-5 pt-20">
          <div className="flex items-end justify-between gap-4 text-white">
            <div>
              <div className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-white/65 sm:block">
                Browser-native tools
              </div>
              <div className="mt-1.5 text-[17px] font-medium sm:text-[19px]">无需上传，无需安装。</div>
            </div>
            <span className="hidden shrink-0 rounded-full bg-white/15 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] backdrop-blur-md sm:inline-flex">
              100% local
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="container-page grid items-center gap-14 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pb-20 lg:pt-24">
        <div className="max-w-[560px]">
          <span className="eyebrow animate-rise">浏览器本地工具箱</span>
          <h1
            className="display mt-6 text-[clamp(2.55rem,7vw,4.4rem)] text-ink animate-rise"
            style={{ animationDelay: '60ms' }}
          >
            把工具，
            <br />
            留在浏览器里。
          </h1>
          <p
            className="mt-6 max-w-[420px] text-[14.5px] leading-[1.9] text-muted animate-rise"
            style={{ animationDelay: '120ms' }}
          >
            无需上传，也无需安装。所有处理都在浏览器里完成。
          </p>
        </div>
        <SpecimenCard />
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
    '浏览器本地工具箱：图片格式转换、图片裁剪、实时声谱图、节拍器、编码与加密、时间戳转换。无需上传，所有处理都在本地完成。',
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
