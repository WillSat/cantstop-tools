import type { ReactNode } from 'react';
import { AlertIcon, CopyIcon } from '../icons';
import {
  MATCH_LIMIT,
  type RegexErrorCode,
  type RegexMatch,
  type RegexState,
} from '../../lib/regex';
import { t } from '../../lib/i18n';

interface RegexResultsProps {
  className?: string;
  state: RegexState;
  text: string;
  onCopyMatches: () => void;
  onLocate: (start: number, end: number) => void;
}

function matchCountLabel(count: number): string {
  const formatted = count.toLocaleString();
  return count === 1 ? t('1 match', '1 个匹配') : t(`${formatted} matches`, `${formatted} 个匹配`);
}

function errorFallback(code: RegexErrorCode | null): string {
  if (code === 'worker-unavailable') {
    return t('The matching Worker could not start.', '无法启动后台线程');
  }
  if (code === 'worker-failed') {
    return t('The matching Worker failed to run.', '后台线程运行失败');
  }
  return t('Invalid regular expression.', '无效的正则表达式');
}

function DisplayValue({ value }: { value: string }) {
  if (value === '') return <span className="text-faint">∅</span>;
  return <>{value}</>;
}

function HighlightedText({ text, matches }: { text: string; matches: RegexMatch[] }) {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  matches.forEach((match, index) => {
    if (match.value.length === 0 || match.index < cursor) return;
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    nodes.push(
      <mark
        key={`${match.index}-${index}`}
        className="rounded-[2px] bg-match text-match-ink [box-decoration-break:clone]"
      >
        {text.slice(match.index, match.index + match.value.length)}
      </mark>,
    );
    cursor = match.index + match.value.length;
  });

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return <>{nodes}</>;
}

function MatchGroups({ match }: { match: RegexMatch }) {
  const groups = match.groups
    .map((value, index) => ({ key: `$${index + 1}`, label: `$${index + 1}`, value }))
    .concat(
      match.named.map((group) => ({
        key: `name-${group.name}`,
        label: group.name,
        value: group.value,
      })),
    )
    .filter((group) => group.value !== null);

  if (groups.length === 0) return null;

  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {groups.map((group) => (
        <span
          key={group.key}
          className="max-w-full rounded-md border border-line bg-raised px-1.5 py-0.5 font-mono text-[10.5px] leading-relaxed text-muted"
        >
          <span className="text-faint">{group.label}=</span>
          <span className="break-all text-ink">
            <DisplayValue value={group.value ?? ''} />
          </span>
        </span>
      ))}
    </div>
  );
}

function statusPresentation(state: RegexState): { label: string; tone: string; dot: string } {
  if (state.status === 'idle') {
    return { label: t('Waiting for input', '等待输入'), tone: 'text-faint', dot: 'bg-line-strong' };
  }
  if (state.status === 'running') {
    return {
      label: t('Matching in Worker', '后台匹配中'),
      tone: 'text-muted',
      dot: 'bg-accent pulse-dot',
    };
  }
  if (state.status === 'done') {
    const duration = state.durationMs < 0.1 ? '<0.1' : state.durationMs.toFixed(1);
    return {
      label: `${state.truncated ? '≥' : ''}${matchCountLabel(state.matches.length)} · ${duration} ms`,
      tone: 'text-success',
      dot: 'bg-success',
    };
  }
  if (state.status === 'timeout') {
    return { label: t('Timed out', '计算超时'), tone: 'text-danger', dot: 'bg-danger' };
  }
  return { label: t('Pattern error', '表达式错误'), tone: 'text-danger', dot: 'bg-danger' };
}

export function RegexResults({
  className,
  state,
  text,
  onCopyMatches,
  onLocate,
}: RegexResultsProps) {
  const hasMatches = state.status === 'done' && state.matches.length > 0;
  const status = statusPresentation(state);
  const errorDetail = state.error?.detail ?? errorFallback(state.error?.code ?? null);

  return (
    <section className={className}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[13px] font-medium text-ink">{t('Matches', '匹配结果')}</h2>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[10.5px] ${status.tone}`}
            aria-live="polite"
          >
            <span className={`size-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
            {status.label}
          </span>
          <button
            type="button"
            onClick={onCopyMatches}
            disabled={!hasMatches}
            aria-describedby={!hasMatches ? 'regex-copy-help' : undefined}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3.5 text-[11.5px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            <CopyIcon size={13} />
            {t('Copy matches', '复制匹配')}
          </button>
          <span id="regex-copy-help" className="sr-only">
            {state.status === 'running'
              ? t('Matching is still running.', '正在匹配中。')
              : t('There are no matches to copy.', '当前没有可复制的匹配。')}
          </span>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {state.status === 'idle' ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 text-center">
            <span className="font-mono text-[22px] text-faint">/.../</span>
            <p className="text-[12px] text-muted">
              {t('Enter a pattern to see matches', '输入表达式后显示匹配结果')}
            </p>
          </div>
        ) : null}

        {state.status === 'running' ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center">
            <span className="pulse-dot size-2 rounded-full bg-accent" />
            <p className="text-[12px] text-muted">
              {t('Matching in the background…', '正在后台线程匹配…')}
            </p>
            <p className="text-[10.5px] text-faint">
              {t('The page stays responsive', '页面主线程保持可用')}
            </p>
          </div>
        ) : null}

        {state.status === 'error' ? (
          <div
            id="regex-error"
            role="alert"
            className="rounded-xl border border-danger/25 bg-danger/5 p-3"
          >
            <div className="flex gap-2.5">
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-danger" />
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-danger">
                  {t('Pattern error', '表达式错误')}
                </p>
                <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-danger/80">
                  {errorDetail}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {state.status === 'timeout' ? (
          <div role="alert" className="rounded-xl border border-danger/25 bg-danger/5 p-3">
            <div className="flex gap-2.5">
              <AlertIcon size={15} className="mt-0.5 shrink-0 text-danger" />
              <div>
                <p className="text-[12px] font-medium text-danger">{t('Timed out', '计算超时')}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-danger/80">
                  {t(
                    'The Worker was terminated. Check the pattern for catastrophic backtracking.',
                    '后台线程已终止。请检查表达式是否存在灾难性回溯。',
                  )}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {state.status === 'done' && !hasMatches ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 text-center">
            <span className="font-mono text-[22px] text-faint">∅</span>
            <p className="text-[12px] text-muted">{t('No matches', '没有匹配')}</p>
            <p className="max-w-[280px] text-[10.5px] leading-relaxed text-faint">
              {t(
                'Try simplifying the pattern, or check the global, multiline and ignore-case flags.',
                '尝试简化表达式，或检查全局、多行与忽略大小写标志。',
              )}
            </p>
          </div>
        ) : null}

        {hasMatches ? (
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="mono-label text-[10px]">
                  {t('Highlighted preview', '高亮预览')}
                </span>
                <span className="font-mono text-[10px] text-faint">
                  {matchCountLabel(state.matches.length)}
                  {state.truncated ? t(` / limit ${MATCH_LIMIT}`, ` / 上限 ${MATCH_LIMIT}`) : ''}
                </span>
              </div>
              <pre className="max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-xl border border-line bg-sunken/30 p-3 font-mono text-sm leading-[1.75] text-ink">
                <HighlightedText text={text} matches={state.matches} />
              </pre>
            </div>

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="mono-label text-[10px]">{t('Match details', '匹配明细')}</span>
                {state.truncated ? (
                  <span className="text-[10px] text-faint">
                    {t(`Showing the first ${MATCH_LIMIT} only`, `仅显示前 ${MATCH_LIMIT} 个`)}
                  </span>
                ) : null}
              </div>
              <div className="max-h-[320px] overflow-auto rounded-xl border border-line">
                <div className="sticky top-0 z-10 grid grid-cols-[28px_52px_minmax(0,1fr)] gap-2 border-b border-line bg-surface px-3 py-2 font-mono text-[10px] text-faint">
                  <span>#</span>
                  <span title={t('0-based character index', '从 0 开始的字符索引')}>
                    {t('Index', '索引')}
                  </span>
                  <span>{t('Match', '匹配')}</span>
                </div>
                <div className="divide-y divide-line px-3">
                  {state.matches.map((match, index) => (
                    <div
                      key={`${match.index}-${index}`}
                      className="grid grid-cols-[28px_52px_minmax(0,1fr)] gap-2 py-2.5"
                    >
                      <span className="font-mono text-[10.5px] text-faint">{index + 1}</span>
                      <button
                        type="button"
                        className="min-h-9 self-start text-left font-mono text-xs text-syntax underline decoration-dotted underline-offset-4"
                        aria-label={t(
                          `Locate match ${index + 1} in test text`,
                          `在测试文本中定位第 ${index + 1} 个匹配`,
                        )}
                        onClick={() => onLocate(match.index, match.index + match.value.length)}
                      >
                        {match.index}
                      </button>
                      <div className="min-w-0">
                        <code className="whitespace-pre-wrap break-all font-mono text-[13px] leading-relaxed text-ink">
                          <DisplayValue value={match.value} />
                        </code>
                        <MatchGroups match={match} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
