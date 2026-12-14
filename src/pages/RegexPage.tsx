import { useEffect, useRef, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { RegexResults } from '../components/regex/RegexResults';
import { useRegexWorker } from '../hooks/useRegexWorker';
import { useLanguage } from '../i18n/I18nProvider';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import { REGEX_FLAGS, regexFlagsString, type RegexFlag } from '../lib/regex';
import {
  REGEX_SAMPLE_PATTERN,
  REGEX_SAMPLE_TEXT_EN,
  REGEX_SAMPLE_TEXT_ZH,
} from '../data/regexSample';

export function RegexPage() {
  const toast = useToast();
  const { language } = useLanguage();
  const sampleText = language === 'zh' ? REGEX_SAMPLE_TEXT_ZH : REGEX_SAMPLE_TEXT_EN;
  const [pattern, setPattern] = useState(REGEX_SAMPLE_PATTERN);
  const [text, setText] = useState(sampleText);
  const [flags, setFlags] = useState<RegexFlag[]>(['g']);

  // Follow the language switch while the sample is still untouched; keep user edits.
  const previousSample = useRef(sampleText);
  useEffect(() => {
    if (previousSample.current === sampleText) return;
    const previous = previousSample.current;
    previousSample.current = sampleText;
    setText((current) => (current === previous ? sampleText : current));
  }, [sampleText]);

  const flagsString = regexFlagsString(flags);
  const result = useRegexWorker(pattern, flagsString, text);
  const lineCount = text.split('\n').length;

  usePageMeta(
    t('Regex Tester · Cantstop Tools', '正则表达式测试 · Cantstop Tools'),
    t(
      'A browser-native regex tester: Worker-based matching, flag toggles, highlighted previews and capture groups.',
      '浏览器本地正则表达式测试工具：后台线程执行匹配、标志切换、高亮预览与捕获组查看。',
    ),
  );

  const toggleFlag = (flag: RegexFlag) => {
    setFlags((current) => {
      if (current.includes(flag)) return current.filter((item) => item !== flag);
      const compatible = current.filter((item) => {
        if (flag === 'u' && item === 'v') return false;
        if (flag === 'v' && item === 'u') return false;
        return true;
      });
      return [...compatible, flag];
    });
  };

  const copyMatches = async () => {
    if (result.matches.length === 0) return;
    const ok = await copyText(result.matches.map((match) => match.value).join('\n'));
    const count = result.matches.length.toLocaleString();
    toast.push(
      ok
        ? result.matches.length === 1
          ? t('1 match copied', '已复制 1 个匹配')
          : t(`${count} matches copied`, `已复制 ${count} 个匹配`)
        : t('Copy failed. Please select it manually.', '复制失败，请手动选择'),
      ok ? 'success' : 'error',
    );
  };

  const characterCount = text.length.toLocaleString();
  const lineCountLabel = lineCount.toLocaleString();

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Regex Tester', '正则表达式测试')} />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="grid lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)]">
          <div className="flex min-w-0 flex-col">
            <div className="p-4 sm:p-5">
              <h2 className="text-[13px] font-medium text-ink">{t('Pattern', '表达式')}</h2>

              <div className="mt-4 flex h-11 items-center rounded-xl border border-line bg-surface px-3 transition-colors focus-within:border-accent/60">
                <span className="shrink-0 font-mono text-[13px] text-faint">/</span>
                <textarea
                  value={pattern}
                  onChange={(event) => setPattern(event.target.value.replace(/\r?\n/g, ''))}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.preventDefault();
                  }}
                  rows={1}
                  wrap="off"
                  dir="ltr"
                  aria-label={t('Regular expression', '正则表达式')}
                  aria-invalid={result.status === 'error' ? true : undefined}
                  aria-describedby={result.status === 'error' ? 'regex-error' : undefined}
                  placeholder={t('Enter a regular expression', '输入正则表达式')}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  className="h-full min-w-0 flex-1 resize-none overflow-x-auto overflow-y-hidden whitespace-pre bg-transparent px-1 py-[11px] font-mono text-[12.5px] leading-[20px] text-ink outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden placeholder:text-faint"
                />
                <span className="ml-2 shrink-0 border-l border-line pl-2 font-mono text-[10.5px] text-faint">
                  /{flagsString}
                </span>
              </div>

              <div
                className="mt-3 flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('Flags', '标志')}
              >
                <span className="mr-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
                  {t('Flags', '标志')}
                </span>
                {REGEX_FLAGS.map((item) => {
                  const active = flags.includes(item.flag);
                  const description = t(item.descriptionEn, item.description);
                  return (
                    <button
                      key={item.flag}
                      type="button"
                      aria-pressed={active}
                      aria-label={t(`${item.flag}: ${description}`, `${item.flag}：${description}`)}
                      title={description}
                      onClick={() => toggleFlag(item.flag)}
                      className={`flex size-9 items-center justify-center rounded-lg border font-mono text-[11.5px] transition-colors ${
                        active
                          ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                          : 'border-line bg-surface text-faint hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      {item.flag}
                    </button>
                  );
                })}
              </div>

              <div
                className="mt-2 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] leading-relaxed text-muted"
                aria-hidden="true"
              >
                {REGEX_FLAGS.map((item) => (
                  <span key={item.flag}>
                    {item.flag} {t(item.labelEn, item.label)}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-1 flex-col border-t border-line p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-medium text-ink">{t('Test text', '测试文本')}</h2>
                  <p className="mt-1 text-[10.5px] text-faint">
                    {t('Edit or paste your own content', '可直接编辑或粘贴自己的内容')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setText(sampleText)}
                  disabled={text === sampleText}
                  className="inline-flex h-9 items-center rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                >
                  {t('Restore sample', '恢复示例')}
                </button>
              </div>

              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-label={t('Test text', '测试文本')}
                spellCheck={false}
                className="mt-3 min-h-[320px] w-full flex-1 resize-y rounded-xl border border-line bg-sunken/30 p-3 font-mono text-[11.5px] leading-[1.75] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60"
              />

              <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] text-faint">
                <span>
                  {text.length === 1
                    ? t('1 character', '1 字符')
                    : t(`${characterCount} characters`, `${characterCount} 字符`)}
                </span>
                <span>
                  {lineCount === 1
                    ? t('1 line', '1 行')
                    : t(`${lineCountLabel} lines`, `${lineCountLabel} 行`)}
                </span>
              </div>
            </div>
          </div>

          <RegexResults
            className="min-w-0 border-t border-line lg:border-l lg:border-t-0"
            state={result}
            text={text}
            onCopyMatches={() => void copyMatches()}
          />
        </div>
      </section>

      <ToolGuide id="regex" />
    </div>
  );
}
