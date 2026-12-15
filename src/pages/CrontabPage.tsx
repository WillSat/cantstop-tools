import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolGuide } from '../components/common/ToolGuide';
import { CronCalculator } from '../components/cron/CronCalculator';
import { t } from '../lib/i18n';

export function CrontabPage() {
  usePageMeta(
    t('Crontab Calculator · Cantstop Tools', 'Crontab 执行时间计算 · Cantstop Tools'),
    t(
      'Preview the next five runs of a crontab expression in your local time zone, with syntax validation and common presets. Everything runs locally in your browser.',
      '按本地时区预览 crontab 表达式的接下来 5 次执行时间，支持语法校验与常用预设，全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page tool-page max-w-[840px]">
      <h1 className="tool-title">{t('Crontab Calculator', 'Crontab 执行时间计算')}</h1>

      <div className="mx-auto max-w-[720px]">
        <CronCalculator />
        <ToolGuide id="crontab" />
      </div>
    </div>
  );
}
