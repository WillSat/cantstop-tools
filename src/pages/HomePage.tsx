import { Link } from 'react-router-dom';
import { ArrowRightIcon } from '../components/icons';
import { ToolSearch } from '../components/home/ToolSearch';
import { CharacterSphere } from '../components/home/CharacterSphere';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';
import { HOME_META, TOOL_CATEGORIES } from '../lib/tools';
import { cn } from '../lib/utils';

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="hero-art pointer-events-none absolute inset-0" aria-hidden="true">
        <CharacterSphere />
      </div>

      <div className="container-page relative z-10 py-7 sm:py-12 lg:pb-20 lg:pt-20">
        <h1
          className="display max-w-[780px] text-[clamp(1.8rem,8.7vw,2.55rem)] leading-[1.16] sm:text-[clamp(2.55rem,7vw,4.8rem)] sm:leading-[1.05] text-ink animate-rise"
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

function ToolsSection() {
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-6 sm:py-10 lg:py-14">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="display text-2xl sm:text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">
            {t('Tools', '工具')}
          </h2>

          <ToolSearch />
        </div>

        <div className="mt-2.5 sm:mt-6">
          {TOOL_CATEGORIES.map((group, groupIndex) => (
            <section
              key={group.id}
              className={cn(
                'grid gap-3 py-4.5 sm:py-6 lg:grid-cols-[168px_minmax(0,1fr)] lg:gap-x-10 lg:py-8',
                groupIndex > 0 && 'border-t border-line',
              )}
            >
              <header className="flex items-baseline justify-between gap-3 lg:sticky lg:top-24 lg:flex-col lg:items-start lg:gap-1.5 lg:self-start">
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-ink">
                  {t(group.category[0], group.category[1])}
                </h3>
                <span className="mono-label">{String(group.tools.length).padStart(2, '0')}</span>
              </header>

              <div className="grid gap-2.5 sm:gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {group.tools.map((tool) => (
                  <Link
                    key={tool.to}
                    to={tool.to}
                    className="group relative flex flex-col sm:min-h-[98px] rounded-2xl border border-line bg-surface px-4 py-3 sm:py-4 transition-colors duration-300 hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h4
                        className={cn(
                          'text-base leading-snug tracking-[-0.025em] text-ink',
                          tool.featured ? 'font-semibold' : 'font-medium',
                        )}
                      >
                        {t(tool.title[0], tool.title[1])}
                      </h4>
                      <ArrowRightIcon
                        size={14}
                        className="mt-0.5 shrink-0 text-faint transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-ink"
                      />
                    </div>

                    <p className="mt-1.5 text-description leading-normal text-muted">
                      {t(tool.description[0], tool.description[1])}
                    </p>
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
    t(HOME_META.title[0], HOME_META.title[1]),
    t(HOME_META.description[0], HOME_META.description[1]),
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
