import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons';
import { cn } from '../lib/utils';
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
          alt="图像处理样例：暖色背景上的抽象几何构图"
          className="h-full w-full object-cover"
          width={1200}
          height={1500}
          fetchPriority="high"
        />
        <div className="absolute left-4 top-4 rounded-full border border-white/25 bg-ink/45 px-2.5 py-1 font-mono text-[10px] tracking-[0.04em] text-white backdrop-blur-md">
          kyoto-023.heic
        </div>
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent px-5 pb-5 pt-20">
          <div className="flex items-end justify-between gap-4 text-white">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/65">
                HEIC → AVIF
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-[17px] tabular-nums text-white/60 line-through decoration-white/30">
                  12.4 MB
                </span>
                <ArrowRightIcon size={13} className="translate-y-px text-white/50" />
                <span className="text-[19px] font-medium tabular-nums">2.1 MB</span>
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 font-mono text-[11px] tabular-nums backdrop-blur-md">
              −83%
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
          <span className="eyebrow animate-rise">浏览器本地图像工具</span>
          <h1
            className="display mt-6 text-[clamp(2.55rem,7vw,4.4rem)] text-ink animate-rise"
            style={{ animationDelay: '60ms' }}
          >
            把图像处理，
            <br />
            留在设备上。
          </h1>
          <p
            className="mt-6 max-w-[420px] text-[14.5px] leading-[1.9] text-muted animate-rise"
            style={{ animationDelay: '120ms' }}
          >
            无需上传，所有处理都在浏览器里完成。
          </p>
        </div>
        <SpecimenCard />
      </div>
    </section>
  );
}

const tools = [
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
  {
    index: '03',
    to: '/encoder',
    title: '编码与加密',
    description: 'Base64、哈希与 AES 加解密。',
    tags: ['Base64', '哈希', 'AES'],
  },
];

function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-14 lg:py-20">
        <h2 className="display text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">工具</h2>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool, index) => (
            <Link
              key={tool.to}
              to={tool.to}
              className={cn(
                'group flex flex-col justify-between rounded-[24px] border border-line bg-surface p-6 shadow-panel transition-colors duration-300 hover:border-line-strong lg:p-7',
                index === tools.length - 1 && 'sm:col-span-2 lg:col-span-1',
              )}
            >
              <div className="flex items-center justify-between">
                <span className="mono-label">{tool.index}</span>
                <ArrowRightIcon
                  size={16}
                  className="text-faint transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-ink"
                />
              </div>
              <div className="mt-10">
                <h3 className="text-[21px] font-medium tracking-[-0.03em] text-ink">
                  {tool.title}
                </h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{tool.description}</p>
                <div className="mt-5 flex flex-wrap gap-1.5">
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
      </div>
    </section>
  );
}

export function HomePage() {
  usePageMeta(
    'Cantstop Tools · 浏览器本地图像工具',
    '浏览器本地图像与文本工具：格式转换、图片裁剪，以及 Base64 / 哈希 / AES 编码加密。文件从不离开你的设备。',
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
