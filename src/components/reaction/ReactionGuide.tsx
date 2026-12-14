import { REACTION_STANDARDS } from '../../lib/reaction';
import { t } from '../../lib/i18n';

export function ReactionGuide() {
  return (
    <section className="mt-4 rounded-[24px] border border-line bg-surface/60 p-5 sm:p-6">
      <h2 className="text-[13px] font-medium text-ink">
        {t('About the reaction test', '关于反应力测试')}
      </h2>

      <p className="mt-2 max-w-[660px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'This test measures how quickly you react to a visual signal. The screen stays dark, then lights up — click the area or press Space as soon as it changes. The average across rounds is your score; clicking before the signal restarts the round.',
          '本测试测量你对视觉信号的反应速度。屏幕会先保持深色，随后突然变亮——变亮后立刻点击区域或按空格键。多轮平均成绩决定最终评级；信号出现前点击会重新开始本轮。',
        )}
      </p>
      <p className="mt-1.5 max-w-[660px] text-[11.5px] leading-relaxed text-muted">
        {t(
          'Relax your hand, keep your eyes on the centre and avoid guessing. Display and input latency vary by device, so compare results on the same setup.',
          '手部放松，视线保持在中心，不要预判。不同设备的屏幕与输入延迟不同，建议在同一设备上比较成绩。',
        )}
      </p>

      <div className="mt-5 overflow-hidden rounded-xl border border-line bg-surface">
        <div className="grid grid-cols-2 gap-2 border-b border-line bg-sunken/40 px-3 py-2 sm:px-4">
          <span className="mono-label">{t('Grade', '等级')}</span>
          <span className="mono-label">{t('Average', '平均反应时间')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 border-b border-line/60 px-3 py-2.5 text-[11.5px] sm:px-4">
          <span className="font-mono text-ink">{t('Excellent', '优秀')}</span>
          <span className="font-mono tabular-nums text-ink">
            ≤ {REACTION_STANDARDS.excellent}ms
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2 px-3 py-2.5 text-[11.5px] sm:px-4">
          <span className="font-mono text-ink">{t('Pass', '及格')}</span>
          <span className="font-mono tabular-nums text-ink">≤ {REACTION_STANDARDS.pass}ms</span>
        </div>
      </div>

      <p className="mt-3 max-w-[660px] text-[10px] leading-relaxed text-faint">
        {t(
          'Grades use the average of all rounds. A common adult average is around 250ms. Reference only — age, device and input method all affect the result.',
          '评级按全部轮次的平均成绩计算。成年人平均约 250ms，仅供参考——年龄、设备与输入方式都会影响结果。',
        )}
      </p>
    </section>
  );
}
