import { useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { RegexResults } from '../components/regex/RegexResults';
import { useRegexWorker } from '../hooks/useRegexWorker';
import { copyText } from '../lib/clipboard';
import {
  REGEX_FLAGS,
  regexFlagsString,
  type RegexFlag,
} from '../lib/regex';
import {
  REGEX_SAMPLE_PATTERN,
  REGEX_SAMPLE_TEXT,
} from '../data/regexSample';

export function RegexPage() {
  const toast = useToast();
  const [pattern, setPattern] = useState(REGEX_SAMPLE_PATTERN);
  const [text, setText] = useState(REGEX_SAMPLE_TEXT);
  const [flags, setFlags] = useState<RegexFlag[]>(['g']);

  const flagsString = regexFlagsString(flags);
  const result = useRegexWorker(pattern, flagsString, text);
  const lineCount = text.split('\n').length;
  const duration = result.durationMs < 0.1 ? '<0.1' : result.durationMs.toFixed(1);

  usePageMeta(
    '正则表达式 · Cantstop Tools',
    '浏览器本地正则表达式测试工具：后台线程执行匹配、标志切换、高亮预览与捕获组查看。',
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
    toast.push(
      ok ? `已复制 ${result.matches.length.toLocaleString()} 个匹配` : '复制失败，请手动选择',
      ok ? 'success' : 'error',
    );
  };

  const statusLabel =
    result.status === 'idle'
      ? '等待输入'
      : result.status === 'running'
        ? '后台匹配中'
        : result.status === 'done'
          ? `${result.truncated ? '≥' : ''}${result.matches.length.toLocaleString()} 个匹配 · ${duration} ms`
          : result.status === 'timeout'
            ? '计算超时'
            : '表达式错误';

  const statusTone =
    result.status === 'done'
      ? 'text-success'
      : result.status === 'error' || result.status === 'timeout'
        ? 'text-danger'
        : result.status === 'running'
          ? 'text-muted'
          : 'text-faint';

  const statusDot =
    result.status === 'done'
      ? 'bg-success'
      : result.status === 'error' || result.status === 'timeout'
        ? 'bg-danger'
        : result.status === 'running'
          ? 'bg-accent pulse-dot'
          : 'bg-line-strong';

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title="正则表达式" />

      <section className="mt-8 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="grid lg:grid-cols-[minmax(0,0.94fr)_minmax(0,1.06fr)]">
          <div className="flex min-w-0 flex-col">
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-[13px] font-medium text-ink">表达式</h2>
                  <p className="mt-1 text-[10px] text-faint">在后台线程执行，不阻塞页面</p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[9.5px] ${statusTone}`}
                  aria-live="polite"
                >
                  <span className={`size-1.5 rounded-full ${statusDot}`} />
                  {statusLabel}
                </span>
              </div>

              <div className="mt-4 flex h-11 items-center rounded-xl border border-line bg-surface px-3 transition-colors focus-within:border-accent/60">
                <span className="shrink-0 font-mono text-[13px] text-faint">/</span>
                <input
                  value={pattern}
                  onChange={(event) => setPattern(event.target.value)}
                  aria-label="正则表达式"
                  placeholder="输入正则表达式"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  autoComplete="off"
                  className="h-full min-w-0 flex-1 bg-transparent px-1 font-mono text-[12.5px] text-ink outline-none placeholder:text-faint"
                />
                <span className="ml-2 shrink-0 border-l border-line pl-2 font-mono text-[10.5px] text-faint">
                  /{flagsString}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
                  Flags
                </span>
                {REGEX_FLAGS.map((item) => {
                  const active = flags.includes(item.flag);
                  return (
                    <button
                      key={item.flag}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${item.flag}：${item.description}`}
                      title={item.description}
                      onClick={() => toggleFlag(item.flag)}
                      className={`flex size-6 items-center justify-center rounded-md border font-mono text-[10px] transition-colors ${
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

              <div className="mt-2 flex flex-wrap gap-x-2 gap-y-0.5 text-[8.5px] text-faint" aria-hidden="true">
                {REGEX_FLAGS.map((item) => (
                  <span key={item.flag}>
                    {item.flag} {item.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-1 flex-col border-t border-line p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-medium text-ink">测试文本</h2>
                  <p className="mt-1 text-[10px] text-faint">可直接编辑或粘贴自己的内容</p>
                </div>
                <button
                  type="button"
                  onClick={() => setText(REGEX_SAMPLE_TEXT)}
                  disabled={text === REGEX_SAMPLE_TEXT}
                  className="inline-flex h-8 items-center rounded-full border border-line px-3 text-[10.5px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:opacity-40"
                >
                  恢复示例
                </button>
              </div>

              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-label="测试文本"
                spellCheck={false}
                className="mt-3 min-h-[320px] w-full flex-1 resize-y rounded-xl border border-line bg-sunken/30 p-3 font-mono text-[11.5px] leading-[1.75] text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60"
              />

              <div className="mt-2 flex items-center justify-between font-mono text-[9px] text-faint">
                <span>{text.length.toLocaleString()} 字符</span>
                <span>{lineCount.toLocaleString()} 行</span>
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
    </div>
  );
}
