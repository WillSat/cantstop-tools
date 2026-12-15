import { LatexTool } from '../components/latex/LatexTool';
import { usePageMeta } from '../hooks/useSiteMeta';
import { t } from '../lib/i18n';

export function LatexPage() {
  usePageMeta(
    t('LaTeX Formula Renderer · Cantstop Tools', 'LaTeX 公式渲染 · Cantstop Tools'),
    t(
      'Compose LaTeX formulas with a visual editor and seven symbol categories, preview them, and export transparent SVG vector images. Everything runs in your browser.',
      '通过可视化编辑器和七类符号面板编写 LaTeX 公式，实时预览并导出透明 SVG 矢量图；所有处理都在浏览器本地完成。',
    ),
  );

  return (
    <div className="container-page tool-page">
      <h1 className="tool-title">{t('LaTeX Formula Renderer', 'LaTeX 公式渲染')}</h1>

      <div className="mx-auto max-w-[1080px]">
        <LatexTool />
      </div>
    </div>
  );
}
