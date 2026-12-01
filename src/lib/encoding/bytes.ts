import { t } from '../i18n';

const CHUNK = 0x8000;

export function textToBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

export function bytesToText(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(index, index + CHUNK));
  }
  return btoa(binary);
}

export function base64ToBytes(input: string): Uint8Array {
  let value = input
    .trim()
    .replace(/^data:[^,]*;base64,/i, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');

  if (!value) throw new Error(t('No Base64 content to decode.', '没有可解码的 Base64 内容。'));
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new Error(t('Invalid Base64: illegal characters.', '不是有效的 Base64：包含非法字符。'));
  }
  if (value.length % 4 === 1) {
    throw new Error(t('Invalid Base64: incorrect length.', '不是有效的 Base64：长度不正确。'));
  }
  value = value.padEnd(Math.ceil(value.length / 4) * 4, '=');

  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new Error(t('Invalid Base64 content.', '不是有效的 Base64 内容。'));
  }

  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  let output = '';
  for (const byte of bytes) {
    output += byte.toString(16).padStart(2, '0');
  }
  return output;
}

export function hexToBytes(input: string): Uint8Array {
  const value = input
    .trim()
    .replace(/^0x/i, '')
    .replace(/\s+/g, '');
  if (!value) throw new Error(t('No Hex content to decode.', '没有可解码的 Hex 内容。'));
  if (value.length % 2 !== 0 || /[^0-9a-f]/i.test(value)) {
    throw new Error(
      t(
        'Invalid Hex: expected an even number of hexadecimal characters.',
        '不是有效的 Hex：应为偶数长度的十六进制字符。',
      ),
    );
  }
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export interface DetectedImage {
  mimeType: string;
  extension: string;
  label: string;
  previewable: boolean;
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, index) => bytes[index] === value);
}

/** Detect common image containers from decoded bytes. */
export function detectImageBytes(bytes: Uint8Array): DetectedImage | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mimeType: 'image/png', extension: 'png', label: 'PNG', previewable: true };
  }
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { mimeType: 'image/jpeg', extension: 'jpg', label: 'JPG', previewable: true };
  }
  if (bytes.length >= 6) {
    const header = String.fromCharCode(...bytes.subarray(0, 6));
    if (header === 'GIF87a' || header === 'GIF89a') {
      return { mimeType: 'image/gif', extension: 'gif', label: 'GIF', previewable: true };
    }
  }
  if (bytes.length >= 12) {
    const riff = String.fromCharCode(...bytes.subarray(0, 4));
    const webp = String.fromCharCode(...bytes.subarray(8, 12));
    if (riff === 'RIFF' && webp === 'WEBP') {
      return { mimeType: 'image/webp', extension: 'webp', label: 'WebP', previewable: true };
    }
    const box = String.fromCharCode(...bytes.subarray(4, 8));
    if (box === 'ftyp') {
      const brand = String.fromCharCode(...bytes.subarray(8, 12));
      if (brand === 'avif' || brand === 'avis') {
        return { mimeType: 'image/avif', extension: 'avif', label: 'AVIF', previewable: true };
      }
      if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)) {
        return { mimeType: 'image/heic', extension: 'heic', label: 'HEIC', previewable: false };
      }
    }
  }
  if (startsWith(bytes, [0x42, 0x4d])) {
    return { mimeType: 'image/bmp', extension: 'bmp', label: 'BMP', previewable: true };
  }
  if (startsWith(bytes, [0xff, 0x0a])) {
    return { mimeType: 'image/jxl', extension: 'jxl', label: 'JXL', previewable: false };
  }
  return null;
}

export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  return `data:${mimeType};base64,${bytesToBase64(bytes)}`;
}
