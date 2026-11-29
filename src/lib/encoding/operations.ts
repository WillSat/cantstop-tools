import type { HashAlgorithm } from './hashes';

export type EncoderOperation = 'base64' | 'url' | 'hex' | HashAlgorithm | 'aes';
export type EncoderDirection = 'encode' | 'decode';
export type EncoderInputKind = 'text' | 'image';

export interface OperationMeta {
  id: EncoderOperation;
  label: string;
  group: '编码' | '哈希' | '加密';
}

export const OPERATIONS: OperationMeta[] = [
  { id: 'base64', label: 'Base64', group: '编码' },
  { id: 'url', label: 'URL', group: '编码' },
  { id: 'hex', label: 'Hex', group: '编码' },
  { id: 'md5', label: 'MD5', group: '哈希' },
  { id: 'sha1', label: 'SHA-1', group: '哈希' },
  { id: 'sha256', label: 'SHA-256', group: '哈希' },
  { id: 'sha512', label: 'SHA-512', group: '哈希' },
  { id: 'aes', label: 'AES', group: '加密' },
];

export const IMAGE_OPERATIONS: EncoderOperation[] = [
  'base64',
  'md5',
  'sha1',
  'sha256',
  'sha512',
];

export const HASH_OPERATIONS: HashAlgorithm[] = ['md5', 'sha1', 'sha256', 'sha512'];

export function isHashOperation(operation: EncoderOperation): operation is HashAlgorithm {
  return (HASH_OPERATIONS as string[]).includes(operation);
}

export function isReversibleOperation(operation: EncoderOperation): boolean {
  return operation === 'base64' || operation === 'url' || operation === 'hex' || operation === 'aes';
}

export function operationLabel(operation: EncoderOperation): string {
  return OPERATIONS.find((item) => item.id === operation)?.label ?? operation;
}
