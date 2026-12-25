import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, ChevronDownIcon } from '../components/icons';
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

      <div className="container-page relative z-10 py-6 sm:py-10 lg:py-12">
        <h1
          className="display max-w-[780px] text-[clamp(1.65rem,7.5vw,2.5rem)] font-[580] leading-[1.18] sm:text-[clamp(2.5rem,4.4vw,3.75rem)] text-ink animate-rise"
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
  const [category, setCategory] = useState('');
  const groups = category
    ? TOOL_CATEGORIES.filter((group) => group.id === category)
    : TOOL_CATEGORIES;
  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page pt-5 pb-12 sm:pt-8">
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 sm:flex">
          <h2 className="display mr-auto text-[22px] font-[560] sm:text-[28px] text-ink">
            {t('Tools', '工具')}
          </h2>

          <div className="relative shrink-0">
            <select
              aria-label={t('Filter by category', '按分类筛选')}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 max-w-[62vw] appearance-none rounded-full border border-line bg-surface pl-3 pr-6 text-[13px] text-ink hover:border-line-strong sm:h-11 sm:max-w-none sm:pl-4 sm:pr-9 sm:text-sm"
            >
              <option value="">{t('All categories', '全部分类')}</option>
              {TOOL_CATEGORIES.map((group) => (
                <option key={group.id} value={group.id}>
                  {t(...group.category)}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              size={14}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 sm:right-3"
            />
          </div>
          <ToolSearch key={category} groups={groups} />
        </div>

        <div className="mt-1">
          {groups.map((group, groupIndex) => (
            <section
              key={group.id}
              className={cn(
                'grid gap-3 py-4.5 sm:py-6 lg:grid-cols-[150px_minmax(0,1fr)] lg:gap-x-7 lg:py-7',
                groupIndex > 0 && 'border-t border-line',
              )}
            >
              <header className="flex items-baseline justify-between gap-3 lg:sticky lg:top-24 lg:flex-col lg:items-start lg:gap-1.5 lg:self-start">
                <h3 className="text-[15px] font-medium tracking-[-0.01em] text-ink">
                  {t(group.category[0], group.category[1])}
                </h3>
                <span className="mono-label">{String(group.tools.length).padStart(2, '0')}</span>
              </header>

              <div className="grid gap-2.5 sm:gap-3 sm:grid-cols-2 xl:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]">
                {group.tools.map((tool) => (
                  <Link
                    key={tool.to}
                    to={tool.to}
                    className="group relative flex flex-col justify-center sm:min-h-[84px] rounded-2xl border border-line bg-surface px-4 py-3 sm:py-4 transition-colors duration-150 hover:border-accent/70"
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

                    <p className="mt-1 text-description leading-normal text-muted">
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
