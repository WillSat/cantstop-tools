import { useCallback, useEffect } from 'react';
import { useEncoder } from '../hooks/useEncoder';
import { usePageMeta, useWindowPaste } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolGuide } from '../components/common/ToolGuide';
import { InputCard } from '../components/encoder/InputCard';
import { OperationPanel } from '../components/encoder/OperationPanel';
import { OutputCard } from '../components/encoder/OutputCard';
import { t } from '../lib/i18n';
import { triggerDownload } from '../lib/utils';
import { copyText } from '../lib/clipboard';

export function EncoderPage() {
  const encoder = useEncoder();
  const toast = useToast();
  const { canRun, run, setImage } = encoder;

  usePageMeta(
    t('Encode & Encrypt · Cantstop Tools', '编码与加密 · Cantstop Tools'),
    t(
      'Base64, URL and Hex encoding, MD5 / SHA hashing and AES-256-GCM encryption — all in the browser. Text and image input supported.',
      '在浏览器本地完成 Base64、URL、Hex 编解码，MD5 / SHA 哈希计算，以及 AES-256-GCM 加解密。支持文本与图片输入。',
    ),
  );

  const handlePastedFiles = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (file) setImage(file);
    },
    [setImage],
  );
  useWindowPaste(handlePastedFiles);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        if (canRun) {
          event.preventDefault();
          void run();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canRun, run]);

  const copyResult = async () => {
    if (encoder.result?.kind !== 'text') return;
    const ok = await copyText(encoder.result.text);
    toast.push(
      ok
        ? t('Copied', '已复制')
        : t('Copy failed. Select the text manually.', '复制失败，请手动选择文本'),
      ok ? 'success' : 'error',
    );
  };

  const downloadResult = () => {
    if (!encoder.result) return;
    if (encoder.result.kind === 'text') {
      triggerDownload(
        new Blob([encoder.result.text], { type: 'text/plain;charset=utf-8' }),
        encoder.result.fileName,
      );
    } else {
      triggerDownload(encoder.result.blob, encoder.result.fileName);
    }
  };

  return (
    <div className="container-page tool-page">
      <h1 className="tool-title">{t('Encode & Encrypt', '编码与加密')}</h1>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px] min-[82.5rem]:grid-cols-[minmax(0,1fr)_clamp(20rem,24vw,24rem)_minmax(0,1fr)]">
        <InputCard
          className="lg:col-start-1 lg:row-start-1"
          inputKind={encoder.inputKind}
          text={encoder.text}
          image={encoder.image}
          onKindChange={encoder.setInputKind}
          onTextChange={encoder.setText}
          onImageChange={encoder.setImage}
          onRemoveImage={encoder.removeImage}
        />

        <aside className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 min-[82.5rem]:row-span-1">
          <OperationPanel
            inputKind={encoder.inputKind}
            operation={encoder.operation}
            direction={encoder.direction}
            password={encoder.password}
            isRunning={encoder.isRunning}
            canRun={encoder.canRun}
            runLabel={encoder.runLabel}
            runHint={encoder.runHint}
            onOperationChange={encoder.setOperation}
            onDirectionChange={encoder.setDirection}
            onPasswordChange={encoder.setPassword}
            onRun={() => void encoder.run()}
          />
        </aside>

        <OutputCard
          className="lg:col-start-1 lg:row-start-2 min-[82.5rem]:col-start-3 min-[82.5rem]:row-start-1"
          result={encoder.result}
          error={encoder.error}
          onCopy={() => void copyResult()}
          onDownload={downloadResult}
        />
      </div>

      <ToolGuide id="encoder" />
    </div>
  );
}
