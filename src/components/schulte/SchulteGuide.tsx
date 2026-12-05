import { SCHULTE_SIZES, type SchulteSize } from '../../hooks/useSchulteTable';
import { SCHULTE_STANDARDS, formatStandard } from '../../lib/schulte';
import { t } from '../../lib/i18n';
import { cn } from '../../lib/utils';

interface SchulteGuideProps {
  currentSize: SchulteSize;
}

export function SchulteGuide({ currentSize }: SchulteGuideProps) {
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">
        {t('About the Schulte table', '关于舒尔特方格')}
      </h2>

      <p className="mt-2 max-w-[660px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'The Schulte table is a classic attention exercise: numbers are scattered across the grid, and you find them in ascending order. A shorter time means faster visual search and steadier concentration.',
          '舒尔特方格是一种经典的注意力练习：数字被打乱分布在方格中，你需要按从小到大的顺序依次找出。用时越短，说明视觉搜索越快、注意力越稳定。',
        )}
      </p>
      <p className="mt-1.5 max-w-[660px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'Keep your gaze near the centre and scan with peripheral vision. One or two short sessions a day is enough.',
          '练习时尽量把视线停留在方格中心，用余光搜寻数字；每天 1–2 次即可。',
        )}
      </p>

      <div className="mt-5 overflow-hidden rounded-xl border border-line bg-surface">
        <div className="grid grid-cols-3 gap-2 border-b border-line bg-sunken/40 px-3 py-2 sm:px-4">
          <span className="mono-label">{t('Grid', '尺寸')}</span>
          <span className="mono-label">{t('Pass', '及格')}</span>
          <span className="mono-label">{t('Excellent', '优秀')}</span>
        </div>
        {SCHULTE_SIZES.map((size, index) => {
          const standard = SCHULTE_STANDARDS[size];
          const active = size === currentSize;
          return (
            <div
              key={size}
              className={cn(
                'grid grid-cols-3 gap-2 px-3 py-2.5 text-[11.5px] sm:px-4',
                index > 0 && 'border-t border-line/60',
                active && 'bg-accent-soft/40',
              )}
            >
              <span className={cn('font-mono', active ? 'font-medium text-ink' : 'text-muted')}>
                {size}×{size}
              </span>
              <span className={cn('font-mono tabular-nums', active ? 'text-ink' : 'text-muted')}>
                {formatStandard(standard.pass)}
              </span>
              <span className={cn('font-mono tabular-nums', active ? 'text-ink' : 'text-muted')}>
                {formatStandard(standard.excellent)}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-3 max-w-[660px] text-[10px] leading-relaxed text-faint">
        {t(
          'Reference times assume a clean run with no mistakes, on mouse or touch, in a quiet room. Grades use the finish time; mistakes are tracked separately.',
          '标准按无失误、鼠标或触屏、安静环境估算，仅供参考。评级按完成用时计算，失误单独记录。',
        )}
      </p>
    </section>
  );
}
