import { ColorTool } from '../components/color/ColorTool';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';

export function ColorPage() {
  usePageMeta(
    t('Color Tool · Cantstop Tools', '颜色工具 · Cantstop Tools'),
    t(
      'Explore a color visually, convert between HEX, RGB, HSL, HSV, CMYK, CIELAB, CIELCH and OKLCH, and build same-hue, complementary, split-complementary, triadic and square palettes. All processing happens locally.',
      '可视化查看颜色，在 HEX、RGB、HSL、HSV、CMYK、CIELAB、CIELCH 与 OKLCH 之间转换，并生成同色相、互补、分裂互补、三角对立与正方形配色。全部在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Color Tool', '颜色工具')} />

      <div className="mx-auto mt-7 max-w-[1080px]">
        <ColorTool />
      </div>
    </div>
  );
}
