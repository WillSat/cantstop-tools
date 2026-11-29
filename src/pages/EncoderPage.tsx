import { useCallback, useEffect } from 'react';
import { useEncoder } from '../hooks/useEncoder';
import { usePageMeta, useWindowPaste } from '../hooks/useSiteMeta';
import { useToast } from '../components/ui/Toast';
import { ToolPageHeader } from '../components/common/ToolPageHeader';
import { InputCard } from '../components/encoder/InputCard';
import { OperationPanel } from '../components/encoder/OperationPanel';
import { OutputCard } from '../components/encoder/OutputCard';
import { triggerDownload } from '../lib/utils';

function copyWithFallback(text: string): boolean {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function EncoderPage() {
  const encoder = useEncoder();
  const toast = useToast();

  usePageMeta(
    '编码与加密 · Cantstop Tools',
    '在浏览器本地完成 Base64、URL、Hex 编解码，MD5 / SHA 哈希计算，以及 AES-256-GCM 加解密。支持文本与图片输入。',
  );

  const handlePastedFiles = useCallback(
    (files: File[]) => {
      const file = files[0];
      if (file) encoder.setImage(file);
    },
    [encoder.setImage],
  );
  useWindowPaste(handlePastedFiles);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        if (encoder.canRun) {
          event.preventDefault();
          void encoder.run();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [encoder.canRun, encoder.run]);

  const copyResult = async () => {
    if (encoder.result?.kind !== 'text') return;
    try {
      await navigator.clipboard.writeText(encoder.result.text);
      toast.push('已复制', 'success');
    } catch {
      if (copyWithFallback(encoder.result.text)) toast.push('已复制', 'success');
      else toast.push('复制失败，请手动选择文本', 'error');
    }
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
    <div className="container-page pb-16 pt-8 sm:pt-9 lg:pb-20 lg:pt-12">
      <ToolPageHeader title="编码与加密" />

      <div className="mt-8 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_356px]">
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

        <aside className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <OperationPanel
            inputKind={encoder.inputKind}
            operation={encoder.operation}
            direction={encoder.direction}
            password={encoder.password}
            isRunning={encoder.isRunning}
            canRun={encoder.canRun}
            runLabel={encoder.runLabel}
            onOperationChange={encoder.setOperation}
            onDirectionChange={encoder.setDirection}
            onPasswordChange={encoder.setPassword}
            onRun={() => void encoder.run()}
          />
        </aside>

        <OutputCard
          className="lg:col-start-1 lg:row-start-2"
          result={encoder.result}
          error={encoder.error}
          onCopy={() => void copyResult()}
          onDownload={downloadResult}
        />
      </div>
    </div>
  );
}
