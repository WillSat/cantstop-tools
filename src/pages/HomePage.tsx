import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRightIcon, CloseIcon, SearchIcon } from '../components/icons';
import { CharacterSphere } from '../components/home/CharacterSphere';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';
import { cn } from '../lib/utils';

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

/**
 * Tool naming standard:
 * - English is Title Case. Converters end with "Converter", calculators with
 *   "Calculator", testers/tests with "Tester"/"Test", generators with
 *   "Generator"; format lists use " / " and no arrows.
 * - Chinese pairs each suffix: 转换 / 计算 / 测试 / 生成器. 转换 and 计算 take
 *   no extra 器. Established object names (节拍器, 舒尔特方格) stay as-is.
 * - The card title, page heading and meta title must use the same name.
 */
const toolGroups: Array<{ category: Copy; tools: Array<{ index: string; to: string; title: Copy; description: Copy; tags: Copy[] }> }> = [
  {
    category: ['Image', '图像'],
    tools: [
      {
        index: '01',
        to: '/image-converter',
        title: ['Image Converter', '图片格式转换'],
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
        title: ['Special Symbols', '特殊符号'],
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
        title: ['Regex Tester', '正则表达式测试'],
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
    category: ['Human Benchmark', '人类测试'],
    tools: [
      {
        index: '10',
        to: '/reaction-test',
        title: ['Reaction Time Test', '反应速度测试'],
        description: [
          'Measure your visual reaction time over several rounds.',
          '通过多轮测试测量你的视觉反应速度。',
        ],
        tags: [
          ['Milliseconds', '毫秒'],
          ['Rounds', '多轮'],
          ['Space', '空格键'],
        ],
      },
      {
        index: '11',
        to: '/schulte-table',
        title: ['Schulte Table', '舒尔特方格'],
        description: [
          'Find shuffled numbers in order as fast as you can.',
          '按顺序尽快找出打乱的数字，测试注意力与视觉搜索。',
        ],
        tags: [
          ['Attention', '注意力'],
          ['Timer', '计时'],
          ['Grades', '评级'],
        ],
      },
    ],
  },
  {
    category: ['Calculation & Data', '计算与数据'],
    tools: [
      {
        index: '12',
        to: '/chmod',
        title: ['Chmod Calculator', 'Chmod 权限计算'],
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
        index: '13',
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
        index: '14',
        to: '/data-converter',
        title: ['Data Format Converter', '数据格式转换'],
        description: [
          'Convert between CSV, JSON, YAML and Java properties files.',
          '在 CSV、JSON、YAML 与 Java Properties 之间互相转换。',
        ],
        tags: [
          ['CSV', 'CSV'],
          ['JSON', 'JSON'],
          ['YAML', 'YAML'],
          ['Properties', 'Properties'],
        ],
      },
      {
        index: '15',
        to: '/calculator',
        title: ['Advanced Calculator', '高级计算'],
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
      {
        index: '16',
        to: '/crontab',
        title: ['Crontab Calculator', 'Crontab 执行时间计算'],
        description: [
          'Preview the next runs of a cron expression in your time zone.',
          '按本地时区计算 crontab 表达式的接下来几次执行时间。',
        ],
        tags: [
          ['Cron', 'Cron'],
          ['Schedule', '定时任务'],
          ['Local time', '本地时区'],
        ],
      },
    ],
  },
];

function escapeSearchPattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A whole word in descriptions, so "base" does not match "worker-based". */
function containsWholeWord(text: string, token: string): boolean {
  if (!/^[a-z0-9]+$/i.test(token)) return text.includes(token);
  return new RegExp(`(^|[^a-z0-9])${escapeSearchPattern(token)}($|[^a-z0-9])`, 'i').test(text);
}

type ToolGroup = (typeof toolGroups)[number];
type SearchResult = { tool: ToolGroup['tools'][number]; group: ToolGroup };

function ToolsSection() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(/\s+/) : [];

  const results = useMemo<SearchResult[]>(() => {
    if (tokens.length === 0) return [];

    return toolGroups.flatMap((group) =>
      group.tools
        .filter((tool) => {
          const primary = [
            group.category[0],
            group.category[1],
            tool.title[0],
            tool.title[1],
            ...tool.tags.flat(),
          ]
            .join(' ')
            .toLowerCase();
          const description = [tool.description[0], tool.description[1]].join(' ').toLowerCase();
          return tokens.every(
            (token) => primary.includes(token) || containsWholeWord(description, token),
          );
        })
        .map((tool) => ({ tool, group })),
    );
  }, [tokens]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const updateQuery = (value: string) => {
    setQuery(value);
    setActiveIndex(0);
    setOpen(value.trim().length > 0);
  };

  const close = () => setOpen(false);

  const selectResult = (result: SearchResult) => {
    close();
    navigate(result.tool.to);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (results.length === 0) return;
      if (!open) setOpen(true);
      setActiveIndex((index) => (index + 1) % results.length);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) return;
      if (!open) setOpen(true);
      setActiveIndex((index) => (index - 1 + results.length) % results.length);
      return;
    }
    if (event.key === 'Enter') {
      if (open && results[activeIndex]) {
        event.preventDefault();
        selectResult(results[activeIndex]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (open) close();
      else if (query) updateQuery('');
    }
  };

  const showPanel = open && normalizedQuery.length > 0;
  const listboxId = 'tool-search-results';

  return (
    <section id="tools" className="scroll-mt-24 border-t border-line">
      <div className="container-page py-14 lg:py-20">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="display text-[clamp(1.9rem,3.6vw,2.7rem)] text-ink">
            {t('Tools', '工具')}
          </h2>

          <div
            ref={searchWrapRef}
            className="relative w-full sm:w-[340px]"
            onBlur={(event) => {
              const nextTarget = event.relatedTarget as Node | null;
              // When the pointer goes down on a result, the browser can blur
              // the input before the link receives its click. Do not tear down
              // the popover in that case; the outside-pointer listener closes
              // it when the click actually lands elsewhere.
              if (!nextTarget) return;
              if (!event.currentTarget.contains(nextTarget)) close();
            }}
          >
            <SearchIcon
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
            />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(event) => updateQuery(event.target.value)}
              onFocus={() => {
                if (query.trim()) setOpen(true);
              }}
              onKeyDown={onSearchKeyDown}
              role="combobox"
              aria-label={t('Search tools', '搜索工具')}
              aria-expanded={showPanel}
              aria-controls={showPanel ? listboxId : undefined}
              aria-autocomplete="list"
              aria-activedescendant={
                showPanel && results[activeIndex]
                  ? `tool-search-option-${activeIndex}`
                  : undefined
              }
              placeholder={t('Search tools', '搜索工具')}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-11 text-[12px] text-ink shadow-sm transition-colors placeholder:text-faint focus:border-line-strong focus:outline-none focus:ring-1 focus:ring-line-strong/30"
            />
            {query ? (
              <button
                type="button"
                aria-label={t('Clear search', '清除搜索')}
                onClick={() => {
                  updateQuery('');
                  searchRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-faint transition-colors hover:bg-sunken hover:text-ink"
              >
                <CloseIcon size={12} />
              </button>
            ) : (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-raised px-1.5 py-0.5 font-mono text-[9px] text-faint sm:block"
              >
                /
              </span>
            )}

            {showPanel ? (
              <div className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-[min(26rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-line bg-surface shadow-float">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2">
                  <span className="mono-label">
                    {t('Search results', '搜索结果')}
                  </span>
                  <span className="font-mono text-[9px] text-faint">
                    {String(results.length).padStart(2, '0')}
                  </span>
                </div>

                {results.length > 0 ? (
                  <div
                    id={listboxId}
                    role="listbox"
                    aria-label={t('Matching tools', '匹配工具')}
                    className="max-h-[min(56vh,420px)] overflow-y-auto p-1.5"
                  >
                    {results.map((result, index) => {
                      const title = t(result.tool.title[0], result.tool.title[1]);
                      const category = t(result.group.category[0], result.group.category[1]);
                      return (
                        <Link
                          key={result.tool.to}
                          id={`tool-search-option-${index}`}
                          to={result.tool.to}
                          role="option"
                          aria-selected={index === activeIndex}
                          onClick={close}
                          onMouseEnter={() => setActiveIndex(index)}
                          className={`flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors ${
                            index === activeIndex ? 'bg-sunken' : 'hover:bg-sunken/70'
                          }`}
                        >
                          <span className="mono-label w-5 shrink-0">{result.tool.index}</span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-ink">{title}</p>
                            <p className="mt-0.5 truncate text-[10px] text-faint">{category}</p>
                          </div>
                          <ArrowRightIcon size={13} className="shrink-0 text-faint" />
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <div className="px-4 py-8 text-center">
                    <p className="text-[12px] text-muted">
                      {t(
                        `No tools match “${query.trim()}”`,
                        `没有找到与“${query.trim()}”匹配的工具`,
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        updateQuery('');
                        searchRef.current?.focus();
                      }}
                      className="mt-2.5 text-[10.5px] text-faint underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
                    >
                      {t('Clear search', '清除搜索')}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {normalizedQuery
            ? t(
                `${results.length} ${results.length === 1 ? 'tool' : 'tools'} found`,
                `找到 ${results.length} 个工具`,
              )
            : ''}
        </p>

        <div className="mt-6">
          {toolGroups.map((group, groupIndex) => (
            <section
              key={group.category[0]}
              className={cn(
                'grid gap-3 py-6 lg:grid-cols-[168px_minmax(0,1fr)] lg:gap-x-10 lg:py-8',
                groupIndex > 0 && 'border-t border-line',
              )}
            >
              <header className="flex items-baseline justify-between gap-3 lg:sticky lg:top-24 lg:flex-col lg:items-start lg:gap-1.5 lg:self-start">
                <h3 className="text-[14px] font-medium tracking-[-0.01em] text-ink">
                  {t(group.category[0], group.category[1])}
                </h3>
                <span className="mono-label">
                  {String(group.tools.length).padStart(2, '0')}
                </span>
              </header>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {group.tools.map((tool) => (
                  <Link
                    key={tool.to}
                    to={tool.to}
                    className="group flex min-h-[98px] flex-col rounded-2xl border border-line bg-surface p-4 transition-colors duration-300 hover:border-line-strong"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-baseline gap-2.5">
                        <span className="mono-label shrink-0">{tool.index}</span>
                        <h4 className="text-[15px] font-medium leading-snug tracking-[-0.025em] text-ink">
                          {t(tool.title[0], tool.title[1])}
                        </h4>
                      </div>
                      <ArrowRightIcon
                        size={14}
                        className="mt-1 shrink-0 text-faint transition-all duration-300 group-hover:translate-x-0.5 group-hover:text-ink"
                      />
                    </div>

                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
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
    t('Cantstop Tools · Browser-native toolbox', 'Cantstop Tools · 浏览器本地工具箱'),
    t(
      'A browser-native toolbox for image conversion and cropping, live spectrograms, metronome, encoding and encryption, timestamps, Unicode symbols, regex testing, chmod, fancy text, base conversion, data format conversion, advanced calculation, crontab schedules, reaction timing and attention tests. No uploads; everything runs locally.',
      '浏览器本地工具箱：图片格式转换、图片裁剪、实时声谱图、节拍器、编码与加密、时间戳转换、特殊符号、正则表达式测试、Chmod 权限计算、特殊字体生成器、进制转换、数据格式转换（CSV / JSON / YAML / Properties）、高级计算、Crontab 执行时间计算、反应速度测试与舒尔特方格。无需上传，所有处理都在本地完成。',
    ),
  );

  return (
    <>
      <Hero />
      <ToolsSection />
    </>
  );
}
