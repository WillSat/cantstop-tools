import { Button } from '../ui/Button';
import { SchulteGuide } from './SchulteGuide';
import { schulteGrade } from '../../lib/schulte';
import { SCHULTE_SIZES, useSchulteTable, type SchulteSize } from '../../hooks/useSchulteTable';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

const formatSeconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(2)}s`;

function SizePicker({
  size,
  onSelect,
}: {
  size: SchulteSize;
  onSelect: (value: SchulteSize) => void;
}) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={t('Grid size', '方格尺寸')}>
      <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
        {t('Grid', '尺寸')}
      </span>
      {SCHULTE_SIZES.map((option) => {
        const active = size === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option)}
            className={`h-9 min-w-9 rounded-full border px-3 font-mono text-[11px] transition-colors ${
              active
                ? 'border-accent/50 bg-accent-soft font-medium text-ink'
                : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            {option}×{option}
          </button>
        );
      })}
    </div>
  );
}

function Stat({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-1.5 py-2.5 sm:px-3',
        strong ? 'border-line bg-sunken/50' : 'border-line bg-surface',
      )}
    >
      <span className="mono-label block text-[10px] uppercase tracking-[0.12em]">{label}</span>
      <p
        className={cn(
          'mt-1 font-mono tabular-nums leading-tight text-ink',
          strong ? 'text-[clamp(1.05rem,4.4vw,1.9rem)] leading-none' : 'text-[15px]',
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function SchulteTable() {
  const table = useSchulteTable();
  const { size, phase, numbers, next, elapsed, mistakes, result, wrongTile } = table;
  const total = size * size;
  const found = Math.min(next - 1, total);
  const status =
    phase === 'idle'
      ? `${size} × ${size}`
      : phase === 'playing'
        ? `${found} / ${total}`
        : t('Done', '已完成');

  const grade = result ? schulteGrade(result.size, result.time) : null;
  const gradeLabel =
    grade === 'excellent'
      ? t('Excellent', '优秀')
      : grade === 'pass'
        ? t('Pass', '及格')
        : grade === 'keep'
          ? t('Keep practicing', '继续练习')
          : '';

  return (
    <>
      <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 className="text-[13px] font-medium text-ink">{t('Schulte table', '舒尔特方格')}</h2>
          <span className="mono-label" aria-live="polite">
            {status}
          </span>
        </div>

        <div className="p-4 sm:p-5">
          {phase === 'idle' ? (
            <div className="flex flex-col items-center gap-5 py-6 text-center">
              <p className="display max-w-[440px] text-[clamp(1.5rem,4.2vw,2.1rem)] text-ink">
                {t(`Tap the numbers in order from 1 to ${total}.`, `按顺序点击 1 到 ${total}。`)}
              </p>
              <p className="max-w-[380px] text-[11.5px] leading-relaxed text-muted">
                {t(
                  'Positions are shuffled every round. The timer starts when you tap 1.',
                  '每轮数字位置随机打乱，计时从点击 1 开始。',
                )}
              </p>
              <SizePicker size={size} onSelect={table.selectSize} />
              <Button size="lg" onClick={table.start} className="min-w-[160px]">
                {t('Start', '开始')}
              </Button>
            </div>
          ) : null}

          {phase === 'playing' ? (
            <div>
              <div className="mx-auto mb-4 grid w-full max-w-[420px] grid-cols-3 gap-2">
                <Stat label={t('Time', '用时')} value={formatSeconds(elapsed)} strong />
                <Stat label={t('Mistakes', '失误')} value={String(mistakes)} />
                <Stat label={t('Progress', '进度')} value={`${found}/${total}`} />
              </div>

              <div
                className="mx-auto grid gap-1 sm:gap-2"
                style={{
                  gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
                  maxWidth: Math.min(size * 82, 480),
                }}
              >
                {numbers.map((value) => {
                  const isFound = value < next;
                  const isWrong = wrongTile === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-label={t(`Number ${value}`, `数字 ${value}`)}
                      aria-pressed={isFound}
                      onClick={() => table.pick(value)}
                      style={{
                        fontSize: size <= 4 ? 'clamp(22px, 6vw, 32px)' : 'clamp(15px, 4.4vw, 22px)',
                      }}
                      className={cn(
                        'flex aspect-square select-none touch-manipulation items-center justify-center rounded-xl border font-mono tabular-nums transition-colors duration-150',
                        isWrong
                          ? 'border-danger bg-danger/10 text-danger'
                          : isFound
                            ? 'border-line bg-sunken/60 text-muted line-through'
                            : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken/60',
                      )}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>

              <p className="mt-4 text-center text-[10.5px] text-faint">
                {t(
                  'Tap the next number in order. A wrong tap counts as a mistake.',
                  '按顺序点击下一个数字，点错会计一次失误。',
                )}
              </p>
            </div>
          ) : null}

          {phase === 'done' && result ? (
            <div className="flex flex-col items-center gap-5 py-4 text-center">
              <div className="grid w-full max-w-[420px] grid-cols-3 gap-2">
                <Stat label={t('Time', '用时')} value={formatSeconds(result.time)} strong />
                <Stat label={t('Mistakes', '失误')} value={String(result.mistakes)} />
                <Stat label={t('Average', '平均')} value={formatSeconds(result.time / total)} />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {grade ? (
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em]',
                      grade === 'excellent'
                        ? 'border-accent/40 bg-accent-soft text-accent'
                        : 'border-line bg-surface text-muted',
                    )}
                  >
                    {gradeLabel}
                  </span>
                ) : null}
                <span className="text-[10.5px] text-faint">
                  {t('Based on the finish time', '按完成用时评定')}
                </span>
              </div>

              <SizePicker size={size} onSelect={table.selectSize} />
              <Button size="lg" onClick={table.start} className="min-w-[160px]">
                {t('Try again', '再测一次')}
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <SchulteGuide currentSize={size} />
    </>
  );
}
