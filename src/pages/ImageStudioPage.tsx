import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ImageStudio } from '../components/image-studio/ImageStudio';
import { t } from '../lib/i18n';

export function ImageStudioPage() {
  usePageMeta(
    t('Image Studio · Cantstop Tools', '图片工作台 · Cantstop Tools'),
    t(
      'Crop by ratio, pixels or perspective, build drag-and-drop collages, split images into 2 × 2 or 3 × 3 grids, then convert and export as PNG, JPG, WebP, AVIF or JXL. Everything runs locally in your browser.',
      '按比例、像素或透视裁剪图片，拖拽拼图，切成 2 × 2 或 3 × 3 宫格，再统一转换为 PNG、JPG、WebP、AVIF 或 JXL 导出。全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Image Studio', '图片工作台')} />

      <div className="mx-auto mt-7 max-w-[1120px]">
        <ImageStudio />
      </div>
    </div>
  );
}
