import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { SchulteTable } from '../components/schulte/SchulteTable';
import { t } from '../lib/i18n';

export function SchulteTablePage() {
  usePageMeta(
    t('Schulte Table · Cantstop Tools', '舒尔特方格 · Cantstop Tools'),
    t(
      'A Schulte table attention test: find shuffled numbers in order as fast as you can, with a timer, mistake counter and pass / excellent reference times. Everything runs locally in your browser and no results are stored.',
      '舒尔特方格注意力测试：按顺序尽快找出打乱的数字，记录用时与失误，并给出及格 / 优秀参考评级；全部在浏览器本地完成，不保存任何成绩。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Schulte Table', '舒尔特方格')} />

      <div className="mx-auto mt-8 max-w-[720px]">
        <SchulteTable />
      </div>
    </div>
  );
}
