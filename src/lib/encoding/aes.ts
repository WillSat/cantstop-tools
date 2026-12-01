import { t } from '../i18n';
import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './bytes';

const VERSION = 'v1';
const ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    textToBytes(password) as BufferSource,
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: ITERATIONS,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function assertCrypto() {
  if (!crypto?.subtle) {
    throw new Error(
      t(
        'Web Crypto is not available here. Open the site over HTTPS or localhost.',
        '当前环境不支持 Web Crypto，请通过 HTTPS 或 localhost 访问。',
      ),
    );
  }
}

export async function encryptText(text: string, password: string): Promise<string> {
  assertCrypto();
  if (!password) throw new Error(t('Enter a password.', '请输入密码。'));
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    textToBytes(text) as BufferSource,
  );
  return [
    VERSION,
    bytesToBase64(salt),
    bytesToBase64(iv),
    bytesToBase64(new Uint8Array(cipher)),
  ].join('.');
}

export async function decryptText(payload: string, password: string): Promise<string> {
  assertCrypto();
  if (!password) throw new Error(t('Enter a password.', '请输入密码。'));
  const parts = payload.trim().split('.');
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error(
      t(
        'Invalid encrypted value. Expected the v1.salt.iv.ciphertext format.',
        '加密字符串格式不正确，应为 v1.salt.iv.ciphertext。',
      ),
    );
  }
  try {
    const salt = base64ToBytes(parts[1]);
    const iv = base64ToBytes(parts[2]);
    const cipher = base64ToBytes(parts[3]);
    const key = await deriveKey(password, salt);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource,
    );
    return bytesToText(new Uint8Array(plain));
  } catch {
    throw new Error(
      t(
        'Decryption failed: wrong password, or the content is not a valid encrypted value.',
        '解密失败：密码错误，或内容不是有效的加密结果。',
      ),
    );
  }
}

export const AES_FORMAT_NOTE = {
  en: `AES-256-GCM · output format ${VERSION}.salt.iv.ciphertext`,
  zh: `AES-256-GCM · 输出格式 ${VERSION}.salt.iv.ciphertext`,
};
