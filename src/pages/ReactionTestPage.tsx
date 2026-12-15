import { usePageMeta } from '../hooks/useSiteMeta';
import { ReactionTest } from '../components/reaction/ReactionTest';
import { t } from '../lib/i18n';

export function ReactionTestPage() {
  usePageMeta(
    t('Reaction Time Test · Cantstop Tools', '反应速度测试 · Cantstop Tools'),
    t(
      'Measure your visual reaction time in milliseconds: several rounds, false-start detection, plus fastest, slowest and average results. Everything runs locally in your browser.',
      '测量你的视觉反应时间（毫秒）：多轮测试、抢跑判定，并给出最快、最慢与平均成绩，全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page tool-page max-w-[840px]">
      <h1 className="tool-title">{t('Reaction Time Test', '反应速度测试')}</h1>

      <div className="mx-auto max-w-[760px]">
        <ReactionTest />
      </div>
    </div>
  );
}
