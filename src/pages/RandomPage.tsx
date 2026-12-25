import { useState } from 'react';
import { ToolPage, Choices, CopyResult, field, label, panel } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { t } from '../lib/i18n';
import { drawNumbers, makeGroups } from '../lib/draw';

type Mode = 'numbers' | 'draw' | 'teams';
export function RandomPage() {
  const [mode, setMode] = useState<Mode>('numbers');
  const [min, setMin] = useState('1'),
    [max, setMax] = useState('100');
  const [list, setList] = useState('');
  const [unique, setUnique] = useState(true);
  const [counts, setCounts] = useState({ numbers: '1', draw: '1', teams: '2' });
  const [result, setResult] = useState<string[]>([]);
  const numbers = mode === 'numbers',
    teams = mode === 'teams';
  const count = Number(counts[mode]);
  const names = [
    ...new Set(
      list
        .split(/\r?\n/)
        .map((n) => n.trim())
        .filter(Boolean),
    ),
  ];
  const range = Number(max) - Number(min) + 1;
  const error =
    numbers &&
    (!min ||
      !max ||
      !Number.isSafeInteger(Number(min)) ||
      !Number.isSafeInteger(Number(max)) ||
      range < 1 ||
      range > 2 ** 32)
      ? t(
          'Use safe integers in ascending order, spanning at most 2³² values.',
          '请输入安全整数，最小值不大于最大值，范围最多包含 2³² 个数。',
        )
      : !numbers && names.length > 10000
        ? t('Use at most 10,000 names.', '名单最多 10000 人。')
        : !Number.isInteger(count) || count < 1 || count > 10000
          ? t('Enter a count from 1 to 10,000.', '请输入 1 至 10000 的整数。')
          : numbers && unique && count > range
            ? t(
                'The range is too small for this many unique numbers.',
                '范围内没有足够的不重复整数。',
              )
            : !numbers && count > names.length
              ? t('Add more names or lower the count.', '请增加名单人数或减少数量。')
              : '';
  const action = numbers
    ? t('Generate', '生成随机数')
    : teams
      ? t('Make groups', '随机分组')
      : t('Draw names', '抽签');
  function run() {
    if (error) return;
    if (numbers) setResult(drawNumbers(Number(min), Number(max), count, unique).map(String));
    else if (teams)
      setResult(
        makeGroups(names, count).map(
          (group, i) =>
            t('Group ' + (i + 1), '第 ' + (i + 1) + ' 组') + ' · ' + group.join(t(', ', '、')),
        ),
      );
    else setResult(drawNumbers(0, names.length - 1, count, true).map((i) => names[i]));
  }
  return (
    <ToolPage
      guide={t(
        'The range includes both ends. Each draw starts over. Names are trimmed and deduplicated. Groups differ by at most one person.',
        '随机整数包含上下限，每次重新抽取。名单自动移除空行、首尾空格和重复姓名，同名者可添加编号。各组人数最多相差一人。',
      )}
    >
      <div className="tool-split">
        <section className={panel}>
          <Choices
            name={t('Mode', '模式')}
            value={mode}
            onChange={(key) => {
              setMode(key);
              setResult([]);
            }}
            items={[
              ['numbers', t('Integers', '随机整数')],
              ['draw', t('Draw', '名单抽签')],
              ['teams', t('Groups', '随机分组')],
            ]}
          />
          <form
            className="mt-5 grid content-start gap-4"
            noValidate
            onChange={() => setResult([])}
            onSubmit={(e) => {
              e.preventDefault();
              run();
            }}
          >
            {numbers ? (
              <div className="grid grid-cols-2 gap-3">
                <label className={label}>
                  {t('Minimum', '最小值')}
                  <input
                    className={field}
                    type="number"
                    value={min}
                    onChange={(e) => setMin(e.target.value)}
                  />
                </label>
                <label className={label}>
                  {t('Maximum', '最大值')}
                  <input
                    className={field}
                    type="number"
                    value={max}
                    onChange={(e) => setMax(e.target.value)}
                  />
                </label>
              </div>
            ) : (
              <label className={label}>
                {t('Names · ' + names.length + ' unique', '名单 · 已去重 ' + names.length + ' 人')}
                <textarea
                  className={field}
                  rows={6}
                  placeholder={t('One name per line', '每行一个名字')}
                  value={list}
                  onChange={(e) => setList(e.target.value)}
                />
              </label>
            )}
            <label className={label}>
              {teams
                ? t('Number of groups', '组数')
                : numbers
                  ? t('Count', '生成数量')
                  : t('Winners', '抽取人数')}
              <input
                className={field}
                type="number"
                min={1}
                value={counts[mode]}
                onChange={(e) => setCounts({ ...counts, [mode]: e.target.value })}
              />
            </label>
            {numbers && (
              <label className="flex min-h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={unique}
                  onChange={(e) => setUnique(e.target.checked)}
                />
                {t('No repeats', '不重复')}
              </label>
            )}
            {error && (numbers || list) && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button type="submit" disabled={!!error}>
              {action}
            </Button>
          </form>
        </section>
        <section className={panel + ' flex min-h-56 flex-col justify-between gap-5'}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-ink">{t('Result', '结果')}</h2>
            <CopyResult text={result.join('\n')} />
          </div>
          <div
            role="status"
            className="flex max-h-[60svh] flex-1 flex-col overflow-y-auto rounded-2xl bg-sunken/60 p-4"
          >
            {result.length ? (
              <div
                className={
                  teams
                    ? 'grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))]'
                    : 'my-auto flex flex-wrap justify-center gap-3 text-center text-xl font-medium tabular-nums'
                }
              >
                {result.map((item, i) => (
                  <p
                    key={i}
                    className="min-w-0 wrap-anywhere rounded-xl border border-line bg-surface px-4 py-3 only:border-transparent only:bg-transparent only:text-[clamp(1.75rem,4vw,4rem)] only:leading-tight only:text-accent"
                  >
                    {item}
                  </p>
                ))}
              </div>
            ) : (
              <p className="my-auto text-center text-sm text-muted">
                {numbers
                  ? t('Choose a range and generate numbers.', '设置范围后生成随机数。')
                  : t('Paste a list to get started.', '粘贴名单后即可开始。')}
              </p>
            )}
          </div>
        </section>
      </div>
    </ToolPage>
  );
}
