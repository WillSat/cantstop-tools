import { useState } from 'react';
import { ToolPage, Choices, CopyResult, field, label, panel } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { t, getLanguage } from '../lib/i18n';
import {
  dayNumber,
  dayString,
  today,
  interval,
  shiftDay,
  type DateUnit,
} from '../lib/time/calendar';

export function DateCalculatorPage() {
  const [mode, setMode] = useState<'interval' | 'shift'>('interval');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(() => dayString(dayNumber(today()) + 30));
  const [inclusive, setInclusive] = useState(false);
  const [amount, setAmount] = useState('7');
  const [unit, setUnit] = useState<DateUnit>('days');
  const [sign, setSign] = useState<'plus' | 'minus'>('plus');
  const a = dayNumber(start),
    b = dayNumber(end);
  const { days, work, weekend } = interval(a, b, inclusive);
  const shifted = dayString(
    shiftDay(
      a,
      amount === '' || Number(amount) < 0 ? NaN : Number(amount) * (sign === 'plus' ? 1 : -1),
      unit,
    ),
  );
  const diff = mode === 'interval';
  const valid = diff ? Number.isFinite(days) : !!shifted;
  const summary = diff
    ? t(
        days + ' days · ' + work + ' weekdays · ' + weekend + ' weekend days',
        days + ' 天 · ' + work + ' 个工作日 · ' + weekend + ' 个周末日',
      )
    : shifted;
  const dateProps = { type: 'date', className: field, min: '0001-01-01', max: '9999-12-31' };
  return (
    <ToolPage
      guide={t(
        'Intervals use the earlier date first, even if you reverse the inputs. Month and year shifts stop at the last valid day of the target month.',
        '间隔按先后顺序计算，调换日期不影响结果。按月或年推算时，若目标月份没有对应日期，则取该月最后一天。',
      )}
    >
      <div className="tool-split">
        <section className={panel}>
          <Choices
            name={t('Calculation', '计算方式')}
            value={mode}
            onChange={setMode}
            items={[
              ['interval', t('Date interval', '日期间隔')],
              ['shift', t('Add or subtract', '日期加减')],
            ]}
          />
          <div className="mt-5 grid content-start gap-4">
            <label className={label}>
              {t('Start date', '起始日期')}
              <input {...dateProps} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            {diff ? (
              <>
                <label className={label}>
                  {t('End date', '结束日期')}
                  <input {...dateProps} value={end} onChange={(e) => setEnd(e.target.value)} />
                </label>
                <label className="flex min-h-9 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={inclusive}
                    onChange={(e) => setInclusive(e.target.checked)}
                  />
                  {t('Include both dates', '包含首尾两天')}
                </label>
              </>
            ) : (
              <>
                <Choices
                  name={t('Direction', '方向')}
                  value={sign}
                  onChange={setSign}
                  items={[
                    ['plus', t('+ Add', '＋ 往后')],
                    ['minus', t('− Subtract', '− 往前')],
                  ]}
                />
                <div className="grid grid-cols-2 gap-3">
                  <label className={label}>
                    {t('Amount', '数量')}
                    <input
                      type="number"
                      min="0"
                      className={field}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </label>
                  <label className={label}>
                    {t('Unit', '单位')}
                    <select
                      className={field}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value as DateUnit)}
                    >
                      <option value="days">{t('Days', '天')}</option>
                      <option value="workdays">{t('Weekdays', '工作日')}</option>
                      <option value="weeks">{t('Weeks', '周')}</option>
                      <option value="months">{t('Months', '月')}</option>
                      <option value="years">{t('Years', '年')}</option>
                    </select>
                  </label>
                </div>
              </>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="justify-self-start"
              onClick={() => setStart(today())}
            >
              {t('Start today', '从今天算起')}
            </Button>
          </div>
        </section>
        <section className={panel + ' flex min-h-56 flex-col justify-between gap-5'}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-ink">
              {diff ? t('Days between dates', '相隔天数') : t('Result date', '推算日期')}
            </h2>
            <CopyResult text={valid ? summary : ''} />
          </div>
          <div
            aria-live="polite"
            className="flex flex-1 flex-col justify-center rounded-2xl bg-sunken/60 p-5 sm:p-7"
          >
            {valid ? (
              <>
                <p className="break-words text-[clamp(1.6rem,4vw,4rem)] text-accent font-medium tracking-tight tabular-nums">
                  {diff ? days : shifted}
                </p>
                <p className="mt-2 text-sm text-muted">
                  {diff
                    ? t(
                        work + ' weekdays · ' + weekend + ' weekend days',
                        work + ' 个工作日 · ' + weekend + ' 个周末日',
                      )
                    : new Date(shifted).toLocaleDateString(getLanguage(), {
                        weekday: 'long',
                        timeZone: 'UTC',
                      })}
                </p>
                {diff && days > 0 && (
                  <div aria-hidden="true" className="mt-6">
                    <div className="flex h-2 overflow-hidden rounded-full bg-line-strong">
                      <div className="bg-accent" style={{ width: (100 * work) / days + '%' }} />
                    </div>
                    <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-muted">
                      <span className="flex items-center gap-2">
                        <span className="size-2 rounded-full bg-accent" />
                        {t('Weekdays', '工作日')} {Math.round((100 * work) / days)}%
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="size-2 rounded-full bg-line-strong" />
                        {t('Weekend', '周末')} {100 - Math.round((100 * work) / days)}%
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-danger">
                {t(
                  'Check the dates and enter a nonnegative whole amount within the calendar range.',
                  '请检查日期和数量，使用非负整数，结果年份须在 1 至 9999 之间。',
                )}
              </p>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted">
            {diff && !inclusive && t('Excludes the earlier date. ', '不含较早的一天。')}
            {t(
              'Weekdays are Monday to Friday. Holidays and make-up workdays are ignored.',
              '工作日按周一至周五计算，不考虑节假日和调休。',
            )}
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
