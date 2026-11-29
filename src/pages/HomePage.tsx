import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ImageIcon,
  LayersIcon,
  LockIcon,
  SlidersIcon,
} from '../components/icons';
import { buttonClasses } from '../components/ui/Button';
import { FORMAT_SUPPORT_ROWS, OUTPUT_FORMATS } from '../lib/formats';
import { usePageMeta } from '../hooks/useSiteMeta';

function FormatChips() {
  return (
    <div className="flex flex-wrap gap-1.5">
      {['HEIC', 'AVIF', 'JXL', 'PNG', 'WebP', 'JPG'].map((label) => (
        <span
          key={label}
          className="rounded-full border border-line bg-raised px-2.5 py-1 font-mono text-[10.5px] tracking-[0.04em] text-muted"
        >
          {label}
        </span>
      ))}
    </div>
  );
}

function SpecimenCard() {
  return (
    <div className="relative mx-auto w-full max-w-[430px]">
      <div className="animate-rise relative overflow-hidden rounded-[26px] border border-line bg-surface shadow-float" style={{ animationDelay: '140ms' }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="mono-label">SPECIMEN / 001</span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.08em] text-faint">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            LOCAL
          </span>
        </div>

        <div className="relative aspect-[4/5] overflow-hidden bg-sunken">
          <img
            src="/images/specimen.webp"
            alt="转换样例：暖色纸质背景上的抽象几何构图"
            className="h-full w-full object-cover"
            width={1200}
            height={1500}
            fetchPriority="high"
          />
          <div className="absolute left-4 top-4 rounded-full border border-white/25 bg-ink/45 px-2.5 py-1 font-mono text-[10px] tracking-[0.04em] text-white backdrop-blur-md">
            kyoto-023.heic
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent px-5 pb-5 pt-16">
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

        <div className="flex items-center justify-between px-5 py-3">
          <span className="mono-label">AVIF · LOSSY Q62</span>
          <span className="mono-label">BATCH 12</span>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="container-page grid items-center gap-16 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 lg:pb-24 lg:pt-24">
        <div className="max-w-[600px]">
          <div className="flex animate-rise items-center gap-3">
            <span className="eyebrow">Browser-native image tools</span>
            <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
            <span className="mono-label">EST. 2026</span>
          </div>

          <h1
            className="display mt-7 text-[clamp(2.55rem,7vw,4.4rem)] text-ink animate-rise"
            style={{ animationDelay: '60ms' }}
          >
            把图像处理，
            <br />
            留在设备上。
          </h1>

          <p className="serif-accent mt-4 text-[19px] text-muted animate-rise" style={{ animationDelay: '100ms' }}>
            Local by design.
          </p>

          <p className="mt-6 max-w-[470px] text-[14.5px] leading-[1.9] text-muted animate-rise" style={{ animationDelay: '140ms' }}>
            Cantstop 把专业的图像编解码器搬进浏览器。选择图片、设定格式与质量，剩下的交给你自己的电脑。
            没有上传，没有等待，也没有人看见你的文件。
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3 animate-rise" style={{ animationDelay: '180ms' }}>
            <Link to="/image-converter" className={buttonClasses({ size: 'lg' })}>
              开始转换图片
              <ArrowRightIcon size={16} />
            </Link>
            <a href="#formats" className={buttonClasses({ variant: 'secondary', size: 'lg' })}>
              查看支持格式
            </a>
          </div>

          <ul
            className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[12px] text-faint animate-rise"
            style={{ animationDelay: '220ms' }}
          >
            <li className="flex items-center gap-1.5">
              <LockIcon size={13} className="text-accent" />
              100% 本地处理
            </li>
            <li className="flex items-center gap-1.5">
              <LayersIcon size={13} className="text-accent" />
              批量转换
            </li>
            <li className="flex items-center gap-1.5">
              <SlidersIcon size={13} className="text-accent" />
              有损 / 无损可选
            </li>
          </ul>
        </div>

        <SpecimenCard />
      </div>
    </section>
  );
}

function ToolMiniVisual() {
  return (
    <div className="relative">
      <div className="rounded-2xl border border-line bg-paper p-4 shadow-panel sm:p-5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
            Output format
          </span>
          <span className="font-mono text-[10px] text-faint">06 / 06</span>
        </div>

        <div className="mt-3.5 grid grid-cols-3 gap-2">
          {OUTPUT_FORMATS.map((format) => {
            const active = format.id === 'avif';
            return (
              <div
                key={format.id}
                className={`rounded-xl border px-2.5 py-3 ${
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                <div className="font-mono text-[12px] tracking-[0.04em]">{format.name}</div>
                <div
                  className={`mt-1 font-mono text-[8.5px] tracking-[0.06em] ${
                    active ? 'text-paper/55' : 'text-faint'
                  }`}
                >
                  {format.modes.includes('lossless')
                    ? format.modes.includes('lossy')
                      ? 'LOSSY · LOSSLESS'
                      : 'LOSSLESS'
                    : 'LOSSY'}
                </div>
              </div>
            );
          })}
          <div className="rounded-xl border border-dashed border-line px-2.5 py-3 text-faint">
            <div className="font-mono text-[12px] tracking-[0.04em]">HEIF</div>
            <div className="mt-1 font-mono text-[8.5px] tracking-[0.06em] text-faint/80">READ ONLY</div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl bg-sunken px-3 py-2.5">
          <span className="font-mono text-[10.5px] tracking-[0.04em] text-muted">HEIC → AVIF</span>
          <span className="flex items-center gap-1.5 font-mono text-[10.5px] text-accent">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            READY
          </span>
        </div>
      </div>

      <div className="absolute -bottom-3.5 -right-3 flex items-center gap-1.5 rounded-full border border-line bg-raised px-3 py-1.5 font-mono text-[10px] text-muted shadow-float">
        <span className="text-accent">−83%</span>
        <span className="h-2.5 w-px bg-line-strong" aria-hidden="true" />
        12 files
      </div>
    </div>
  );
}

function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-16 lg:py-24">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="eyebrow">Tools / 01</span>
              <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
            </div>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">
              一个还在生长的工具箱。
            </h2>
          </div>
          <p className="max-w-[360px] text-[13px] leading-relaxed text-muted">
            每个工具都以同样的方式工作：选择文件、设定参数、导出。简单、克制、可预期。
          </p>
        </div>

        <div className="mt-10 grid gap-4 lg:grid-cols-3">
          <Link
            to="/image-converter"
            className="group relative overflow-hidden rounded-[26px] border border-line bg-surface shadow-panel transition-colors duration-300 hover:border-line-strong lg:col-span-2"
          >
            <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:p-10">
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="eyebrow">Tool 01</span>
                  <span className="rounded-full border border-accent/25 bg-accent-soft px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-accent">
                    Available
                  </span>
                </div>
                <h3 className="mt-5 text-[clamp(1.55rem,2.6vw,2rem)] font-medium tracking-[-0.035em] text-ink">
                  图片格式转换器
                </h3>
                <p className="mt-3 max-w-md text-[13px] leading-[1.8] text-muted">
                  读取 HEIC、AVIF、JPEG XL、PNG、WebP 与 JPG，导出为 JPG、PNG、WebP、AVIF 或 JXL。支持批量、有损与无损，以及透明通道。
                </p>
                <div className="mt-6">
                  <FormatChips />
                </div>
                <div className="mt-auto flex items-center gap-2 pt-8 text-[13px] font-medium text-ink">
                  打开工具
                  <ArrowRightIcon
                    size={15}
                    className="transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1"
                  />
                </div>
              </div>
              <ToolMiniVisual />
            </div>
          </Link>

          <div className="flex flex-col gap-4">
            <ComingSoonCard
              index="02"
              title="图片压缩"
              description="在保留观感的前提下，把每张图的体积再压小一点。"
              icon={<LayersIcon size={18} />}
            />
            <ComingSoonCard
              index="03"
              title="尺寸调整"
              description="按长边批量缩放，保持比例，顺便清理 EXIF。"
              icon={<ImageIcon size={18} />}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function ComingSoonCard({
  index,
  title,
  description,
  icon,
}: {
  index: string;
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="group flex flex-1 flex-col justify-between rounded-[22px] border border-dashed border-line-strong/70 p-6 transition-colors duration-300 hover:border-line-strong">
      <div className="flex items-start justify-between">
        <span className="flex size-9 items-center justify-center rounded-full border border-line bg-surface text-muted">
          {icon}
        </span>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint">
          Tool {index} · Soon
        </span>
      </div>
      <div className="mt-8">
        <h3 className="text-[16px] font-medium tracking-[-0.02em] text-ink-soft">{title}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{description}</p>
      </div>
    </div>
  );
}

function QuoteSection() {
  return (
    <section className="border-y border-line bg-sunken/40">
      <div className="container-page py-16 text-center lg:py-24">
        <p className="mx-auto max-w-[760px] text-[clamp(1.6rem,3.7vw,2.6rem)] font-medium leading-[1.4] tracking-[-0.035em] text-ink">
          <span className="block">好的工具应该像一张好纸：</span>
          <span className="block">安静、可靠，始终属于你。</span>
        </p>
        <p className="serif-accent mt-6 text-[17px] text-muted">
          Quiet, dependable, and always yours.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
          <span className="eyebrow">Cantstop design principle</span>
          <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

const principles = [
  {
    index: '01',
    icon: LockIcon,
    title: '本地优先',
    description:
      '解码、编码、打包全部在浏览器里完成。文件不经过任何服务器，也不会留下副本。',
  },
  {
    index: '02',
    icon: LayersIcon,
    title: '批量而不将就',
    description:
      '多选、拖拽或直接粘贴都可以。统一设置、统一进度，一次导出全部结果。',
  },
  {
    index: '03',
    icon: SlidersIcon,
    title: '理解有损与无损',
    description:
      '该无损时无损，该省体积时有损。每种格式的模式与参数都写得清楚，结果可预期。',
  },
];

function PrinciplesSection() {
  return (
    <section id="principles" className="scroll-mt-24">
      <div className="container-page py-16 lg:py-24">
        <div className="flex items-center gap-3">
          <span className="eyebrow">Principles / 02</span>
          <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
        </div>
        <h2 className="display mt-5 max-w-[640px] text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">
          我们把克制写进工具里。
        </h2>

        <div className="mt-12 grid gap-x-10 gap-y-12 md:grid-cols-3">
          {principles.map(({ index, icon: Icon, title, description }) => (
            <div key={index} className="border-t border-line pt-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] tracking-[0.1em] text-faint">{index}</span>
                <Icon size={17} className="text-accent" />
              </div>
              <h3 className="mt-6 text-[16px] font-medium tracking-[-0.02em] text-ink">{title}</h3>
              <p className="mt-2.5 text-[13px] leading-[1.85] text-muted">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Check() {
  return (
    <span className="inline-flex size-5 items-center justify-center rounded-full bg-accent-soft text-accent">
      <CheckIcon size={11} />
    </span>
  );
}

function Dash() {
  return <span className="inline-block h-px w-3 bg-line-strong align-middle" aria-hidden="true" />;
}

function SupportMark({ value, label }: { value: boolean; label: string }) {
  return (
    <span className="inline-flex items-center justify-center" title={label}>
      <span className="sr-only">{label}</span>
      {value ? <Check /> : <Dash />}
    </span>
  );
}

function MobileSupportFlag({ on, label }: { on: boolean; label: string }) {
  if (!on) return null;
  return (
    <span className="rounded-full border border-accent/20 bg-accent-soft px-2 py-0.5 text-[9.5px] text-accent">
      {label}
    </span>
  );
}

function FormatsSection() {
  return (
    <section id="formats" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-16 lg:py-24">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="eyebrow">Formats / 03</span>
              <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
            </div>
            <h2 className="display mt-5 text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">支持格式</h2>
          </div>
          <p className="max-w-[420px] text-[13px] leading-relaxed text-muted">
            六种常见图像格式，完整的有损 / 无损与透明通道支持。
            HEIC 与 HEIF 可以读取，但受限于浏览器，暂时无法导出。
          </p>
        </div>

        <div className="mt-10 overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
          <div className="hidden sm:block">
            <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[11px] text-faint">
                  <th scope="col" className="px-5 py-3.5 font-normal">
                    <span className="font-mono uppercase tracking-[0.12em]">Format</span>
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-normal">
                    读取
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-normal">
                    有损导出
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center font-normal">
                    无损导出
                  </th>
                  <th scope="col" className="hidden px-4 py-3.5 text-center font-normal sm:table-cell">
                    透明通道
                  </th>
                </tr>
              </thead>
              <tbody>
                {FORMAT_SUPPORT_ROWS.map((row) => (
                  <tr
                    key={row.id}
                    className="group border-b border-line/70 transition-colors last:border-b-0 hover:bg-sunken/50"
                  >
                    <th scope="row" className="px-5 py-4 text-left">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[12.5px] tracking-[0.04em] text-ink">
                          {row.label}
                        </span>
                        <span className="text-[11.5px] text-faint">{row.fullName}</span>
                      </div>
                      {row.note ? (
                        <p className="mt-1 text-[11px] text-faint">{row.note}</p>
                      ) : null}
                    </th>
                    <td className="px-4 py-4 text-center">
                      <SupportMark value={row.read} label={row.read ? '支持读取' : '不支持读取'} />
                    </td>
                    <td className="px-4 py-4 text-center">
                      <SupportMark value={row.lossy} label={row.lossy ? '支持有损导出' : '不支持有损导出'} />
                    </td>
                    <td className="px-4 py-4 text-center">
                      <SupportMark
                        value={row.lossless}
                        label={row.lossless ? '支持无损导出' : '不支持无损导出'}
                      />
                    </td>
                    <td className="hidden px-4 py-4 text-center sm:table-cell">
                      <SupportMark value={row.alpha} label={row.alpha ? '支持透明通道' : '不支持透明通道'} />
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
          </div>

          <ul className="divide-y divide-line sm:hidden">
            {FORMAT_SUPPORT_ROWS.map((row) => (
              <li key={row.id} className="px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[12px] tracking-[0.04em] text-ink">
                      {row.label}
                    </span>
                    <span className="text-[10.5px] text-faint">{row.fullName}</span>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <MobileSupportFlag on={row.read} label="读取" />
                    <MobileSupportFlag on={row.lossy} label="有损" />
                    <MobileSupportFlag on={row.lossless} label="无损" />
                    <MobileSupportFlag on={row.alpha} label="透明" />
                  </div>
                </div>
                {row.note ? <p className="mt-1 text-[10px] text-faint">{row.note}</p> : null}
              </li>
            ))}
          </ul>
        </div>

        <p className="mt-4 max-w-[640px] text-[11.5px] leading-relaxed text-faint">
          HEIC / HEIF 无法导出的原因很简单：浏览器里没有可用的 HEVC 编码器。需要更小的体积时，AVIF
          是同一个 HEIF 容器的现代替代品。
        </p>
      </div>
    </section>
  );
}

function CtaSection() {
  return (
    <section className="container-page pb-20 lg:pb-28">
      <div className="relative overflow-hidden rounded-[30px] border border-line bg-surface px-6 py-12 text-center shadow-panel sm:px-10 lg:py-16">
        <div className="flex items-center justify-center gap-3">
          <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
          <span className="eyebrow">Get started</span>
          <span className="h-px w-8 bg-line-strong" aria-hidden="true" />
        </div>
        <h2 className="display mt-5 text-[clamp(1.8rem,3.6vw,2.6rem)] text-ink">从一张图片开始。</h2>
        <p className="mx-auto mt-3.5 max-w-[420px] text-[13px] leading-relaxed text-muted">
          把图片拖进浏览器，选好格式与质量。没有注册，也没有上传进度条。
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link to="/image-converter" className={buttonClasses({ size: 'lg' })}>
            打开图片格式转换器
            <ArrowUpRightIcon size={16} />
          </Link>
          <a href="#formats" className={buttonClasses({ variant: 'ghost', size: 'lg' })}>
            查看格式支持
          </a>
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  usePageMeta(
    'Cantstop Tools · 浏览器本地图像工具',
    '在浏览器里完成图像格式转换：HEIC、AVIF、JPEG XL、PNG、WebP 与 JPG。支持批量、有损与无损，文件从不离开你的设备。',
  );

  return (
    <>
      <Hero />
      <ToolsSection />
      <QuoteSection />
      <PrinciplesSection />
      <FormatsSection />
      <CtaSection />
    </>
  );
}
