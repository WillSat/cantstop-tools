import { Link } from 'react-router-dom';
import { ArrowRightIcon, CheckIcon } from '../components/icons';
import { buttonClasses } from '../components/ui/Button';
import { FORMAT_SUPPORT_ROWS } from '../lib/formats';
import { usePageMeta } from '../hooks/useSiteMeta';

function SpecimenCard() {
  return (
    <div className="relative mx-auto w-full max-w-[420px]">
      <div className="animate-rise relative aspect-[4/5] overflow-hidden rounded-[26px] border border-line bg-sunken shadow-float" style={{ animationDelay: '140ms' }}>
        <img
          src="/images/specimen.webp"
          alt="转换样例：暖色背景上的抽象几何构图"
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
      <div className="container-page grid items-center gap-14 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pb-24 lg:pt-24">
        <div className="max-w-[560px]">
          <span className="eyebrow animate-rise">图片格式转换器</span>

          <h1
            className="display mt-6 text-[clamp(2.55rem,7vw,4.4rem)] text-ink animate-rise"
            style={{ animationDelay: '60ms' }}
          >
            把图像处理，
            <br />
            留在设备上。
          </h1>

          <p className="mt-6 max-w-[420px] text-[14.5px] leading-[1.9] text-muted animate-rise" style={{ animationDelay: '120ms' }}>
            无需上传，所有转换都在浏览器里完成。
          </p>

          <div className="mt-9 animate-rise" style={{ animationDelay: '180ms' }}>
            <Link to="/image-converter" className={buttonClasses({ size: 'lg' })}>
              开始转换
              <ArrowRightIcon size={16} />
            </Link>
          </div>
        </div>

        <SpecimenCard />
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

function SupportMark({ value, label }: { value: boolean; label: string }) {
  return (
    <span className="inline-flex items-center justify-center" title={label}>
      <span className="sr-only">{label}</span>
      {value ? <Check /> : <span className="inline-block h-px w-3 bg-line-strong" aria-hidden="true" />}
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
      <div className="container-page py-14 lg:py-20">
        <h2 className="display text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">支持格式</h2>

        <div className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface shadow-panel">
          <div className="hidden sm:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-line text-[11px] text-faint">
                  <th scope="col" className="px-5 py-3.5 font-normal">
                    格式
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
                  <th scope="col" className="px-4 py-3.5 text-center font-normal">
                    透明
                  </th>
                </tr>
              </thead>
              <tbody>
                {FORMAT_SUPPORT_ROWS.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-sunken/50"
                  >
                    <th scope="row" className="px-5 py-4 text-left">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-[12px] tracking-[0.04em] text-ink">
                          {row.label}
                        </span>
                        {row.note ? <span className="text-[10.5px] text-faint">{row.note}</span> : null}
                      </div>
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
                    <td className="px-4 py-4 text-center">
                      <SupportMark value={row.alpha} label={row.alpha ? '支持透明通道' : '不支持透明通道'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line sm:hidden">
            {FORMAT_SUPPORT_ROWS.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-[12px] tracking-[0.04em] text-ink">{row.label}</span>
                  {row.note ? <span className="text-[10px] text-faint">{row.note}</span> : null}
                </div>
                <div className="flex flex-wrap justify-end gap-1">
                  <MobileSupportFlag on={row.read} label="读取" />
                  <MobileSupportFlag on={row.lossy} label="有损" />
                  <MobileSupportFlag on={row.lossless} label="无损" />
                  <MobileSupportFlag on={row.alpha} label="透明" />
                </div>
              </li>
            ))}
          </ul>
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
      <FormatsSection />
    </>
  );
}
