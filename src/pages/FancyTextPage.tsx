import { useDeferredValue, useMemo, useState } from 'react';
import { usePageMeta } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { ToolGuide } from '../components/common/ToolGuide';
import { FancyTextInput } from '../components/fancy-text/FancyTextInput';
import { FancyTextResults } from '../components/fancy-text/FancyTextResults';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import { convertAllFancyText, type FancyTextStyle } from '../lib/fancyText';

const SAMPLE_EN = 'Hello, world! 123';
const SAMPLE_ZH = '你好，世界！abc 123';

const copyFailedMessage = () =>
  t('Copy failed. Please select it manually.', '复制失败，请手动选择');

export function FancyTextPage() {
  const toast = useToast();
  const [text, setText] = useState(() => t(SAMPLE_EN, SAMPLE_ZH));
  const deferredText = useDeferredValue(text);

  const results = useMemo(() => convertAllFancyText(deferredText), [deferredText]);
  const hasText = deferredText.trim().length > 0;
  const sample = t(SAMPLE_EN, SAMPLE_ZH);

  usePageMeta(
    t('Fancy Text Generator · Cantstop Tools', '特殊字体生成器 · Cantstop Tools'),
    t(
      'Turn A–Z into 13 Unicode styles — bold, italic, script, fraktur, double-struck, monospace, circled and more. Copy any style, or copy them all.',
      '把 A–Z 转换成 13 种 Unicode 风格：粗体、斜体、手写、哥特、空心、等宽、圆圈等，可单独或一次复制全部。',
    ),
  );

  const copyStyle = async (style: FancyTextStyle, value: string) => {
    if (!value) return;
    const label = t(style.labelEn, style.labelZh);
    const ok = await copyText(value);
    toast.push(
      ok ? t(`Copied ${label}`, `已复制 ${label}`) : copyFailedMessage(),
      ok ? 'success' : 'error',
    );
  };

  const copyAll = async () => {
    if (!hasText) return;
    const body = results
      .map(({ style, value }) => t(`${style.labelEn}: ${value}`, `${style.labelZh}：${value}`))
      .join('\n\n');
    const ok = await copyText(body);
    const count = results.length.toLocaleString();
    toast.push(
      ok
        ? t(`All ${count} styles copied`, `已复制全部 ${count} 种样式`)
        : copyFailedMessage(),
      ok ? 'success' : 'error',
    );
  };

  return (
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title={t('Fancy Text Generator', '特殊字体生成器')} />

      <FancyTextInput
        className="mt-8"
        text={text}
        onChange={setText}
        onClear={() => setText('')}
        onSample={() => setText(sample)}
      />

      <FancyTextResults
        className="mt-8"
        results={results}
        hasText={hasText}
        onCopyStyle={(style, value) => void copyStyle(style, value)}
        onCopyAll={() => void copyAll()}
      />

      <ToolGuide id="fancyText" />
    </div>
  );
}
