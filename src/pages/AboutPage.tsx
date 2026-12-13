import { Link } from 'react-router-dom';
import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ArrowUpRightIcon, HeartIcon, LogoMark } from '../components/icons';
import { ACKNOWLEDGEMENTS } from '../lib/acknowledgements';
import { t } from '../lib/i18n';

const REPOSITORY_URL = 'https://github.com/WillSat/cantstop-tools';

export function AboutPage() {
  usePageMeta(
    t('About · Cantstop Tools', '关于 · Cantstop Tools'),
    t(
      'About Cantstop Tools: a browser-native toolbox with no uploads and no account. Source code, support the author, and acknowledgements for the open-source projects used by this site.',
      '关于 Cantstop Tools：无需上传、无需账号的浏览器本地工具箱。包含源码入口、赞赏作者，以及本站使用的开源项目鸣谢。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('About', '关于')} />

      <div className="mx-auto mt-7 max-w-[920px] space-y-4">
        <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
          <div className="p-5 sm:p-7">
            <div className="flex items-center gap-2">
              <LogoMark size={18} className="text-ink" />
              <span className="mono-label">CANTSTOP TOOLS</span>
            </div>
            <h2 className="display mt-4 max-w-[640px] text-[clamp(1.8rem,4.5vw,2.5rem)] text-ink">
              {t('Small tools, kept in the browser.', '把工具，留在浏览器里。')}
            </h2>
            <p className="mt-3 max-w-[680px] text-[12px] leading-relaxed text-muted">
              {t(
                'Cantstop Tools is a collection of everyday utilities that run entirely in your browser. Files are processed locally, with no account and no uploads. Most tools work offline after the first visit.',
                'Cantstop Tools 是一组完全在浏览器中运行的日常工具。文件在本地处理，不需要账号，也不会上传；大多数工具首次打开后可以离线使用。',
              )}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={REPOSITORY_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[11px] text-ink transition-colors hover:border-line-strong hover:bg-sunken"
              >
                <GithubTextMark />
                {t('Source & issues on GitHub', 'GitHub 源码与问题反馈')}
                <ArrowUpRightIcon size={11} className="text-faint" />
              </a>
              <span className="font-mono text-[9px] text-faint">
                {t('Source available · noncommercial license', '源码公开 · 非商业许可')}
              </span>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
          <div className="grid gap-6 p-5 sm:grid-cols-[minmax(0,1fr)_230px] sm:items-center sm:p-7">
            <div>
              <div className="flex items-center gap-2 text-accent">
                <HeartIcon size={14} />
                <span className="mono-label text-accent">{t('SUPPORT', '赞赏')}</span>
              </div>
              <h2 className="mt-3 text-[20px] font-medium tracking-[-0.02em] text-ink">
                {t('Support the author', '赞赏作者')}
              </h2>
              <p className="mt-2 max-w-[460px] text-[11.5px] leading-relaxed text-muted">
                {t(
                  'If this site saved you time, you can scan the QR code with Alipay. Tips are voluntary and every tool stays free.',
                  '如果这个网站为你节省了时间，欢迎使用支付宝扫码赞赏。赞赏完全自愿，所有工具继续免费使用。',
                )}
              </p>
              <p className="mt-3 font-mono text-[10px] tracking-[0.08em] text-ink">
                {t('Alipay · ¥8.88', '支付宝 · ¥8.88')}
              </p>
            </div>
            <figure className="flex flex-col items-center sm:items-end">
              <span className="rounded-xl border border-line bg-white p-3">
                <img
                  src="/alipay-tip.jpg"
                  alt={t('Alipay tip QR code', '支付宝赞赏二维码')}
                  width={200}
                  height={200}
                  loading="lazy"
                  decoding="async"
                  className="size-[200px] object-contain"
                />
              </span>
              <figcaption className="mt-2 text-center font-mono text-[8.5px] text-faint sm:text-right">
                {t('SCAN WITH ALIPAY', '使用支付宝扫码')}
              </figcaption>
            </figure>
          </div>
        </section>

        <section
          id="acknowledgements"
          className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
        >
          <div className="border-b border-line px-5 py-4 sm:px-7 sm:py-5">
            <h2 className="text-[16px] font-medium tracking-[-0.02em] text-ink">
              {t('Open-source acknowledgements', '开源项目鸣谢')}
            </h2>
            <p className="mt-1.5 max-w-[680px] text-[11px] leading-relaxed text-muted">
              {t(
                'This site is built on the work of these projects. Thank you to their maintainers and contributors.',
                '本站建立在这些开源项目的工作之上。感谢所有维护者与贡献者。',
              )}
            </p>
          </div>

          <div className="space-y-6 p-5 sm:p-7">
            {ACKNOWLEDGEMENTS.map((group) => (
              <section key={group.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-[12px] font-medium text-ink">{t(...group.title)}</h3>
                  <span className="font-mono text-[9px] text-faint">
                    {String(group.items.length).padStart(2, '0')}
                  </span>
                </div>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                  {group.items.map((credit) => (
                    <a
                      key={credit.name}
                      href={credit.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex min-w-0 flex-col rounded-xl border border-line bg-surface px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-sunken/40"
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[11.5px] font-medium text-ink">
                          {credit.name}
                        </span>
                        <span className="shrink-0 font-mono text-[8px] text-faint">
                          {credit.license}
                        </span>
                      </span>
                      <span className="mt-1 flex items-start gap-2">
                        <span className="min-w-0 flex-1 text-[10px] leading-relaxed text-faint">
                          {t(credit.description[0], credit.description[1])}
                        </span>
                        <ArrowUpRightIcon
                          size={10}
                          className="mt-0.5 shrink-0 text-faint transition-colors group-hover:text-ink"
                        />
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            ))}

            <p className="border-t border-line pt-4 text-[9.5px] leading-relaxed text-faint">
              {t(
                'This list covers direct dependencies, model weights and typefaces. Transitive dependencies remain under their own licenses. Keep this list in sync with the Acknowledgements section in README.md.',
                '此列表列出直接依赖、模型权重与字体；间接依赖遵循各自许可证。新增依赖时，请同步更新 README.md 的鸣谢列表。',
              )}
            </p>
          </div>
        </section>

        <p className="px-1 pt-1 text-[10px] text-faint">
          <Link to="/" className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink">
            {t('Back to all tools', '返回全部工具')}
          </Link>
        </p>
      </div>
    </div>
  );
}

/** Small text-only GitHub mark so the page does not depend on an icon package. */
function GithubTextMark() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
