import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { t } from '../lib/i18n';
import { encryptText, decryptText } from '../lib/encoding/aes';
import {
  base64ToBytes,
  bytesToBase64,
  bytesToDataUrl,
  bytesToHex,
  bytesToText,
  detectImageBytes,
  hexToBytes,
  textToBytes,
} from '../lib/encoding/bytes';
import { HASH_LABELS, hashBytes } from '../lib/encoding/hashes';
import {
  IMAGE_OPERATIONS,
  isHashOperation,
  type EncoderDirection,
  type EncoderInputKind,
  type EncoderOperation,
} from '../lib/encoding/operations';
import { detectSourceFormat, SOURCE_LABEL } from '../lib/formats';
import { baseName, formatBytes } from '../lib/utils';

export interface EncoderImage {
  file: File;
  url: string;
  previewable: boolean;
  label: string;
  size: number;
}

export type EncoderResult =
  | {
      kind: 'text';
      text: string;
      detail: string;
      fileName: string;
    }
  | {
      kind: 'image';
      blob: Blob;
      url: string | null;
      mimeType: string;
      fileName: string;
      detail: string;
      previewable: boolean;
    };

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function charCountLabel(count: number): string {
  const value = count.toLocaleString();
  return t(`${value} ${count === 1 ? 'character' : 'characters'}`, `${value} 字符`);
}

function friendlyError(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.includes('decrypt') || error.name === 'OperationError') {
      return t(
        'Decryption failed: wrong password, or the content is not a valid encrypted value.',
        '解密失败：密码错误，或内容不是有效的加密结果。',
      );
    }
    return error.message;
  }
  return t('Processing failed. Check the input.', '处理失败，请检查输入内容。');
}

export function useEncoder() {
  const toast = useToast();
  const [inputKind, setInputKindState] = useState<EncoderInputKind>('text');
  const [text, setTextState] = useState('');
  const [image, setImageState] = useState<EncoderImage | null>(null);
  const [operation, setOperationState] = useState<EncoderOperation>('base64');
  const [textDirection, setDirectionState] = useState<EncoderDirection>('encode');
  const direction = inputKind === 'image' ? 'encode' : textDirection;
  const [password, setPasswordState] = useState('');
  const [result, setResult] = useState<EncoderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  const imageUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  }, []);

  const isImageOperation = (next: EncoderOperation) => IMAGE_OPERATIONS.includes(next);

  const setInputKind = useCallback(
    (next: EncoderInputKind) => {
      if (next === inputKind) return;
      setInputKindState(next);
      if (next === 'image' && !isImageOperation(operation)) {
        setOperationState('base64');
      }
      clearResult();
    },
    [inputKind, operation, clearResult],
  );

  const setText = useCallback(
    (next: string) => {
      setTextState(next);
      clearResult();
    },
    [clearResult],
  );

  const setImage = useCallback(
    (file: File) => {
      const source = detectSourceFormat(file);
      if (!file.type.startsWith('image/') && source === 'unknown') {
        toast.push(t('Select an image file.', '请选择图片文件'), 'error');
        return;
      }
      if (file.size === 0) {
        toast.push(t('The image file is empty.', '图片文件为空'), 'error');
        return;
      }
      if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
      const url = URL.createObjectURL(file);
      imageUrlRef.current = url;
      const previewable =
        source === 'png' ||
        source === 'jpg' ||
        source === 'webp' ||
        source === 'avif' ||
        /^image\/(png|jpeg|webp|gif|bmp|svg\+xml|avif)$/.test(file.type);
      const label =
        source !== 'unknown'
          ? SOURCE_LABEL[source]
          : file.type.startsWith('image/')
            ? file.type.slice(6).split('+')[0].toUpperCase()
            : 'IMAGE';
      setImageState({ file, url, previewable, label, size: file.size });
      setInputKindState('image');
      if (!isImageOperation(operation)) {
        setOperationState('base64');
      }
      clearResult();
    },
    [operation, toast, clearResult],
  );

  const removeImage = useCallback(() => {
    if (imageUrlRef.current) {
      URL.revokeObjectURL(imageUrlRef.current);
      imageUrlRef.current = null;
    }
    setImageState(null);
    clearResult();
  }, [clearResult]);

  const setOperation = useCallback(
    (next: EncoderOperation) => {
      if (inputKind === 'image' && !isImageOperation(next)) return;
      setOperationState(next);
      clearResult();
    },
    [inputKind, clearResult],
  );

  const setDirection = useCallback(
    (next: EncoderDirection) => {
      setDirectionState(next);
      clearResult();
    },
    [clearResult],
  );

  const setPassword = useCallback(
    (next: string) => {
      setPasswordState(next);
      clearResult();
    },
    [clearResult],
  );

  const canRun = useMemo(() => {
    if (isRunning) return false;
    if (operation === 'aes' && password.length === 0) return false;
    if (inputKind === 'image') return Boolean(image) && isImageOperation(operation);
    return text.length > 0;
  }, [isRunning, operation, password, inputKind, image, text]);

  let runLabel: string;
  if (operation === 'aes') {
    runLabel = direction === 'encode' ? t('Encrypt', '加密') : t('Decrypt', '解密');
  } else if (isHashOperation(operation)) {
    runLabel = `${t('Compute', '计算')} ${HASH_LABELS[operation]}`;
  } else {
    runLabel = direction === 'encode' ? t('Encode', '编码') : t('Decode', '解码');
  }

  // Visible explanation for the disabled run button, so the reason is never
  // hidden in a tooltip on a control that cannot receive focus.
  let runHint: string | null = null;
  if (!isRunning && !canRun) {
    if (operation === 'aes' && password.length === 0) {
      runHint = t('Enter a password to continue.', '输入密码后继续。');
    } else if (inputKind === 'image') {
      runHint = t('Choose an image to run this operation.', '选择图片后可执行此操作。');
    } else {
      runHint = t('Type or paste text to run this operation.', '输入或粘贴文本后可执行此操作。');
    }
  }

  const decodeBytesToResult = useCallback(
    (bytes: Uint8Array, sourceLabel: string): EncoderResult => {
      const detected = detectImageBytes(bytes);
      if (detected) {
        if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
        const blob = new Blob([bytes as BlobPart], { type: detected.mimeType });
        const url = detected.previewable ? URL.createObjectURL(blob) : null;
        resultUrlRef.current = url;
        return {
          kind: 'image',
          blob,
          url,
          mimeType: detected.mimeType,
          fileName: `decoded.${detected.extension}`,
          detail: `${detected.label} · ${formatBytes(bytes.length)}`,
          previewable: detected.previewable,
        };
      }
      const decodedText = bytesToText(bytes);
      return {
        kind: 'text',
        text: decodedText,
        detail: `${sourceLabel} ${t('decoded', '解码')} · ${charCountLabel(decodedText.length)}`,
        fileName: 'decoded.txt',
      };
    },
    [],
  );

  const run = useCallback(async () => {
    if (!canRun) return;
    setIsRunning(true);
    setError(null);
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
    await nextTick();

    try {
      if (inputKind === 'image') {
        if (!image) throw new Error(t('Choose an image first.', '请先选择图片。'));
        const bytes = new Uint8Array(await image.file.arrayBuffer());

        if (operation === 'base64') {
          const mime = image.file.type.startsWith('image/')
            ? image.file.type
            : (detectImageBytes(bytes)?.mimeType ?? 'application/octet-stream');
          const dataUrl = bytesToDataUrl(bytes, mime);
          setResult({
            kind: 'text',
            text: dataUrl,
            detail: `Data URL · ${formatBytes(bytes.length)}`,
            fileName: `${baseName(image.file.name)}.base64.txt`,
          });
        } else if (isHashOperation(operation)) {
          const digest = hashBytes(operation, bytes);
          setResult({
            kind: 'text',
            text: digest,
            detail: `${HASH_LABELS[operation]} · ${formatBytes(bytes.length)}`,
            fileName: `${baseName(image.file.name)}-${operation}.txt`,
          });
        } else {
          throw new Error(
            t(
              "This operation doesn't work on images. Choose Base64 or a hash.",
              '图片不支持这个操作，请选择 Base64 或哈希。',
            ),
          );
        }
      } else {
        if (operation === 'base64') {
          if (direction === 'encode') {
            const encoded = bytesToBase64(textToBytes(text));
            setResult({
              kind: 'text',
              text: encoded,
              detail: charCountLabel(encoded.length),
              fileName: 'base64.txt',
            });
          } else {
            setResult(decodeBytesToResult(base64ToBytes(text), 'Base64'));
          }
        } else if (operation === 'url') {
          if (direction === 'encode') {
            const encoded = encodeURIComponent(text);
            setResult({
              kind: 'text',
              text: encoded,
              detail: charCountLabel(encoded.length),
              fileName: 'url-encoded.txt',
            });
          } else {
            let decoded: string;
            try {
              decoded = decodeURIComponent(text);
            } catch {
              throw new Error(t('Not valid URL-encoded content.', '不是有效的 URL 编码内容。'));
            }
            setResult({
              kind: 'text',
              text: decoded,
              detail: `${t('URL decoded', 'URL 解码')} · ${charCountLabel(decoded.length)}`,
              fileName: 'url-decoded.txt',
            });
          }
        } else if (operation === 'hex') {
          if (direction === 'encode') {
            const encoded = bytesToHex(textToBytes(text));
            setResult({
              kind: 'text',
              text: encoded,
              detail: charCountLabel(encoded.length),
              fileName: 'hex.txt',
            });
          } else {
            setResult(decodeBytesToResult(hexToBytes(text), 'Hex'));
          }
        } else if (isHashOperation(operation)) {
          const digest = hashBytes(operation, textToBytes(text));
          setResult({
            kind: 'text',
            text: digest,
            detail: `${HASH_LABELS[operation]} · ${charCountLabel(digest.length)}`,
            fileName: `${operation}.txt`,
          });
        } else if (operation === 'aes') {
          if (direction === 'encode') {
            const encrypted = await encryptText(text, password);
            setResult({
              kind: 'text',
              text: encrypted,
              detail: 'AES-256-GCM',
              fileName: 'encrypted.txt',
            });
          } else {
            const decrypted = await decryptText(text, password);
            setResult({
              kind: 'text',
              text: decrypted,
              detail: `${t('AES decrypted', 'AES 解密')} · ${charCountLabel(decrypted.length)}`,
              fileName: 'decrypted.txt',
            });
          }
        }
      }
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setIsRunning(false);
    }
  }, [canRun, inputKind, image, operation, direction, text, password, decodeBytesToResult]);

  return {
    inputKind,
    text,
    image,
    operation,
    direction,
    password,
    result,
    error,
    isRunning,
    canRun,
    runLabel,
    runHint,
    setInputKind,
    setText,
    setImage,
    removeImage,
    setOperation,
    setDirection,
    setPassword,
    run,
  };
}
