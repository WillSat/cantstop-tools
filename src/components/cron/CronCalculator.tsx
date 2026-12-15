import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../i18n/I18nProvider';
import { nextCronRuns, parseCron, type CronError, type CronFieldKey } from '../../lib/cron';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

const DEFAULT_EXPRESSION = '*/15 * * * *';

const PRESETS = [
  { expression: '*/5 * * * *', en: 'Every 5 minutes', zh: '每 5 分钟' },
  { expression: '0 * * * *', en: 'Hourly', zh: '每小时' },
  { expression: '0 0 * * *', en: 'Daily at 00:00', zh: '每天 00:00' },
  { expression: '0 9 * * 1-5', en: 'Weekdays at 09:00', zh: '工作日 09:00' },
  { expression: '0 0 1 * *', en: 'Monthly on the 1st', zh: '每月 1 日' },
] as const;

const FIELD_LABELS: Record<CronFieldKey, readonly [string, string]> = {
  minute: ['minute', '分钟'],
  hour: ['hour', '小时'],
  dayOfMonth: ['day of month', '日期'],
  month: ['month', '月份'],
  dayOfWeek: ['weekday', '星期'],
};

function fieldLabel(field: CronFieldKey): string {
  const [en, zh] = FIELD_LABELS[field];
  return t(en, zh);
}

function capitalField(field: CronFieldKey): string {
  const [en, zh] = FIELD_LABELS[field];
  return t(en.charAt(0).toUpperCase() + en.slice(1), zh);
}

function errorMessage(error: CronError): string {
  if (error.code === 'field-count') {
    return t(
      'Use exactly 5 fields: minute hour day month weekday.',
      '需要 5 个字段：分 时 日 月 周。',
    );
  }
  if (error.code === 'field-step') {
    return t(
      `${capitalField(error.field!)} step must be a positive integer.`,
      `${fieldLabel(error.field!)}的步长必须是正整数。`,
    );
  }
  if (error.code === 'field-range-order') {
    return t(
      `${capitalField(error.field!)} range starts after it ends.`,
      `${fieldLabel(error.field!)}范围的起点大于终点。`,
    );
  }
  if (error.code === 'field-range') {
    const field = fieldLabel(error.field!);
    return t(
      `${capitalField(error.field!)} must be between ${error.min} and ${error.max}.`,
      `${field}必须在 ${error.min}–${error.max} 之间。`,
    );
  }
  return t(
    `Invalid ${fieldLabel(error.field!)} value “${error.token}”.`,
    `${fieldLabel(error.field!)}字段写法无效：“${error.token}”。`,
  );
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function relativeDay(date: Date, now: Date): string {
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86_400_000);
  if (days <= 0) return t('Today', '今天');
  if (days === 1) return t('Tomorrow', '明天');
  return t(`In ${days} days`, `${days} 天后`);
}

export function CronCalculator() {
  const { language } = useLanguage();
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const input = useRef<HTMLInputElement>(null);
  const [expression, setExpression] = useState(DEFAULT_EXPRESSION);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const parsed = useMemo(() => parseCron(expression), [expression]);
  const runs = useMemo(
    () => (parsed.ok ? nextCronRuns(parsed.schedule, 5, now) : []),
    [parsed, now],
  );

  const fields = Array.from(expression.matchAll(/\S+/g));
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const formatRun = (date: Date) => {
    const sameYear = date.getFullYear() === now.getFullYear();
    return new Intl.DateTimeFormat(locale, {
      ...(sameYear ? {} : { year: 'numeric' }),
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  };

  const nowLabel = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const error = parsed.ok ? null : errorMessage(parsed.error);
  const status = parsed.ok ? t('5 fields', '5 字段') : t('Invalid', '无效');

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-[13px] font-medium text-ink">{t('Cron schedule', '执行计划')}</h2>
        <span className="mono-label" aria-live="polite">
          {status}
        </span>
      </div>

      <div className="p-4 sm:p-5">
        <label
          htmlFor="cron-expression"
          className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint"
        >
          {t('Cron expression', 'Cron 表达式')}
        </label>
        <input
          ref={input}
          id="cron-expression"
          value={expression}
          onChange={(event) => setExpression(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-invalid={!parsed.ok}
          aria-describedby={error ? 'cron-error' : undefined}
          placeholder="*/15 * * * *"
          className={cn(
            'mt-1.5 h-12 w-full rounded-xl border bg-surface px-3.5 font-mono text-lg tracking-[0.04em] text-ink outline-none transition-colors placeholder:text-faint',
            parsed.ok
              ? 'border-line focus:border-line-strong'
              : 'border-danger/60 focus:border-danger',
          )}
        />

        {fields.length === 5 && (
          <div className="mt-3 grid grid-cols-5 gap-px overflow-hidden rounded-xl border border-line bg-line">
            {(Object.keys(FIELD_LABELS) as CronFieldKey[]).map((field, i) => {
              const token = fields[i];
              return (
                <button
                  key={field}
                  type="button"
                  aria-label={`${capitalField(field)} ${token[0]}`}
                  title={`${capitalField(field)} · ${token[0]}`}
                  className={cn(
                    'flex min-w-0 flex-col items-center justify-between gap-1 bg-surface px-1 py-2 text-xs text-muted hover:bg-sunken focus-visible:outline-offset-[-3px]',
                    !parsed.ok && parsed.error.field === field && 'bg-danger/5 text-danger',
                  )}
                  onClick={() => {
                    input.current?.focus();
                    input.current?.setSelectionRange(token.index, token.index + token[0].length);
                  }}
                >
                  <span className="hidden sm:block">{capitalField(field)}</span>
                  <span className="sm:hidden" aria-label={capitalField(field)}>
                    {language === 'zh'
                      ? fieldLabel(field)
                      : ['Min', 'Hour', 'Day', 'Month', 'DOW'][i]}
                  </span>
                  <span className="max-w-full truncate font-mono text-sm text-ink">{token[0]}</span>
                </button>
              );
            })}
          </div>
        )}
        {error && (
          <p id="cron-error" role="alert" className="mt-2 text-[13px] leading-relaxed text-danger">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-muted">
          {t(`Local time · ${timeZone}`, `本地时区 · ${timeZone}`)}
        </p>
        <div className="mt-4">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">
            {t('Examples', '示例')}
          </span>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => {
              const active = expression.trim() === preset.expression;
              return (
                <button
                  key={preset.expression}
                  type="button"
                  onClick={() => setExpression(preset.expression)}
                  className={cn(
                    'h-9 rounded-full border px-3 text-[11px] transition-colors',
                    active
                      ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                      : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                  )}
                >
                  {t(preset.en, preset.zh)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[13px] font-medium text-ink">
              {t('Next 5 runs', '接下来 5 次执行')}
            </h3>
            <span className="mono-label">
              {t('Now', '当前')} {nowLabel}
            </span>
          </div>

          {runs.length > 0 ? (
            <ol className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-line">
              {runs.map((run, index) => (
                <li key={run.getTime()} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="mono-label w-6 shrink-0 text-[10px]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <time
                    dateTime={run.toISOString()}
                    className={cn(
                      'min-w-0 flex-1 tabular-nums text-ink',
                      index === 0 ? 'py-2 text-lg font-semibold sm:text-2xl' : 'text-[13px]',
                    )}
                  >
                    {formatRun(run)}
                  </time>
                  <span className="shrink-0 text-[10.5px] text-faint">{relativeDay(run, now)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 rounded-xl border border-line bg-surface px-3 py-3 text-[11.5px] leading-relaxed text-muted">
              {error
                ? t('Fix the expression to see upcoming runs.', '修正表达式后即可查看执行时间。')
                : t('No matching run in the next 8 years.', '未来 8 年内没有匹配的执行时间。')}
            </p>
          )}

          <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
            {t(
              'Calculated in your browser time zone. A server crontab may use a different zone.',
              '按浏览器本地时区计算；服务器上的 crontab 可能使用其他时区。',
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
