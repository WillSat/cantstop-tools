import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { PdfTool } from '../components/pdf/PdfTool';
import { t } from '../lib/i18n';

export function PdfPage() {
  usePageMeta(
    t('PDF Toolkit · Cantstop Tools', 'PDF 工具 · Cantstop Tools'),
    t(
      'View PDF metadata, add or remove pages, rotate, mirror and batch black-and-white pages, merge images into a PDF, split pages into PNG images, and add or remove AES-256 passwords. All processing stays in your browser.',
      '查看 PDF 元数据，增删页面，批量旋转、镜像与黑白化；多图合并为 PDF、把 PDF 拆分为 PNG，并支持 AES-256 加解密。全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('PDF Toolkit', 'PDF 工具')} />

      <div className="mx-auto mt-7 max-w-[1080px]">
        <PdfTool />
      </div>
    </div>
  );
}
