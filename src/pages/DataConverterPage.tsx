import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { DataConverter } from '../components/data/DataConverter';
import { DataConverterGuide } from '../components/data/DataConverterGuide';
import { t } from '../lib/i18n';

export function DataConverterPage() {
  usePageMeta(
    t('Data Format Converter · Cantstop Tools', '数据格式转换 · Cantstop Tools'),
    t(
      'Convert between CSV, JSON, YAML and Java properties in the browser. Paste text or upload a file, with delimiter and header controls, copy and download, and no uploads.',
      '在 CSV、JSON、YAML 与 Java Properties 之间互相转换。可粘贴文本或上传文件，支持分隔符与表头选项、一键复制与下载，全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-4 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Data Format Converter', '数据格式转换')} />

      <div className="mx-auto mt-4 sm:mt-8 max-w-[1080px]">
        <DataConverter />
        <DataConverterGuide />
      </div>
    </div>
  );
}
