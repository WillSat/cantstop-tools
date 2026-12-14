import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function toBytes(data: Uint8Array | ArrayBuffer): Uint8Array {
  return data instanceof Uint8Array ? data : new Uint8Array(data);
}

/**
 * SHA-256 hex digest. Uses WebCrypto when available (fast, native) and falls
 * back to @noble/hashes in environments without SubtleCrypto (e.g. insecure
 * contexts or test DOMs).
 */
export async function sha256Hex(data: Uint8Array | ArrayBuffer): Promise<string> {
  const bytes = toBytes(data);
  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof subtle.digest === 'function') {
    try {
      const digest = await subtle.digest('SHA-256', bytes as unknown as BufferSource);
      return toHex(new Uint8Array(digest));
    } catch {
      // Fall through to the JS implementation below.
    }
  }
  return bytesToHex(nobleSha256(bytes));
}
