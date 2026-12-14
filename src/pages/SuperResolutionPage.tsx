import { usePageMeta } from '../hooks/useSiteMeta';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { SuperResolutionTool } from '../components/superresolution/SuperResolutionTool';
import { t } from '../lib/i18n';

export function SuperResolutionPage() {
  usePageMeta(
    t('AI Super Resolution · Cantstop Tools', 'AI 图片超分辨率 · Cantstop Tools'),
    t(
      'Upscale photos 2× and anime 4× locally with Real-ESRGAN and ONNX Runtime Web on WebGPU. The self-hosted runtime and models load from this site in chunks, are SHA-256 verified and cached in your browser. No uploads.',
      '用 Real-ESRGAN 与 ONNX Runtime Web 在 WebGPU 上本地把照片放大 2×、动漫放大 4×。运行时与模型由本站自托管、分块加载、经 SHA-256 校验并缓存在浏览器中，图片不会上传。',
    ),
  );

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('AI Super Resolution', 'AI 图片超分辨率')} />
      <SuperResolutionTool />
      <ToolGuide id="superResolution" />
    </div>
  );
}
