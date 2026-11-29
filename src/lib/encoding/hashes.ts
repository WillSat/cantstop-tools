import { md5, sha1 } from '@noble/hashes/legacy.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex } from './bytes';

export type HashAlgorithm = 'md5' | 'sha1' | 'sha256' | 'sha512';

export const HASH_LABELS: Record<HashAlgorithm, string> = {
  md5: 'MD5',
  sha1: 'SHA-1',
  sha256: 'SHA-256',
  sha512: 'SHA-512',
};

const HASHERS: Record<HashAlgorithm, (bytes: Uint8Array) => Uint8Array> = {
  md5,
  sha1,
  sha256,
  sha512,
};

export function hashBytes(algorithm: HashAlgorithm, bytes: Uint8Array): string {
  return bytesToHex(HASHERS[algorithm](bytes));
}
