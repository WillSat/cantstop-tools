/**
 * Pure helpers for the self-hosted AI assets (models + ORT runtime).
 *
 * Every asset file served under `/ai/` must stay below 25 MiB. Large binaries
 * are split into fixed-size chunks described by a manifest; the runtime
 * downloads (or reads from Cache Storage), verifies and reassembles them.
 */
export const MAX_ASSET_PART_BYTES = 25 * 1024 * 1024;
/** 16 MiB leaves comfortable headroom below the 25 MiB chunk limit. */
export const ASSET_CHUNK_BYTES = 16 * 1024 * 1024;

export interface ModelAssetPart {
  /** Root-relative URL path, e.g. `/ai/models/repo/revision/model_fp16.onnx.part-001`. */
  path: string;
  bytes: number;
  sha256: string;
}

export interface ModelAssetEntry {
  id: string;
  repo: string;
  revision: string;
  file: string;
  bytes: number;
  sha256: string;
  sourceUrl: string;
  mirrorUrl: string;
  parts: ModelAssetPart[];
}

export interface ModelAssetManifest {
  manifestVersion: number;
  chunkBytes: number;
  maxPartBytes: number;
  models: ModelAssetEntry[];
}

export interface ByteRange {
  offset: number;
  length: number;
}

/** Resolve a root-relative asset path to an absolute same-origin URL. */
export function assetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin =
    typeof location !== 'undefined' && location.origin && location.origin !== 'null'
      ? location.origin
      : 'http://localhost';
  return new URL(path, `${origin}/`).href;
}

/** Split a byte count into sequential ranges of at most `chunkSize` bytes. */
export function planPartRanges(
  totalBytes: number,
  chunkSize: number = ASSET_CHUNK_BYTES,
): ByteRange[] {
  if (!Number.isInteger(totalBytes) || totalBytes < 0) {
    throw new Error(`Invalid asset byte count: ${totalBytes}`);
  }
  if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
    throw new Error(`Invalid chunk size: ${chunkSize}`);
  }
  const ranges: ByteRange[] = [];
  for (let offset = 0; offset < totalBytes; offset += chunkSize) {
    ranges.push({ offset, length: Math.min(chunkSize, totalBytes - offset) });
  }
  return ranges;
}

/**
 * Concatenate byte chunks into one contiguous buffer. When `expectedBytes` is
 * supplied the total length must match exactly, catching truncated downloads.
 */
export function concatChunks(chunks: readonly Uint8Array[], expectedBytes?: number): Uint8Array {
  let total = 0;
  for (const chunk of chunks) total += chunk.byteLength;
  if (expectedBytes !== undefined && total !== expectedBytes) {
    throw new Error(`Expected ${expectedBytes} bytes across chunks, received ${total}.`);
  }
  if (chunks.length === 1) return chunks[0];
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

/** Copy a view into an owned ArrayBuffer (safe to transfer to a worker). */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer as ArrayBuffer;
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/** Structural + size validation for one model entry (does not touch disk). */
export function validateModelAssetEntry(
  entry: ModelAssetEntry,
  chunkBytes: number = ASSET_CHUNK_BYTES,
  maxPartBytes: number = MAX_ASSET_PART_BYTES,
): string[] {
  const errors: string[] = [];
  const label = entry?.id || 'model';
  if (!entry || typeof entry !== 'object') return ['Model asset entry is missing.'];
  if (!Number.isInteger(entry.bytes) || entry.bytes <= 0) {
    errors.push(`${label}: invalid size ${entry.bytes}.`);
  }
  if (!SHA256_PATTERN.test(entry.sha256 ?? '')) {
    errors.push(`${label}: invalid full SHA-256.`);
  }
  if (!Array.isArray(entry.parts) || entry.parts.length === 0) {
    errors.push(`${label}: no parts listed.`);
    return errors;
  }
  let total = 0;
  for (let index = 0; index < entry.parts.length; index += 1) {
    const part = entry.parts[index];
    const partLabel = `${label} part ${index + 1}`;
    if (!part || typeof part !== 'object') {
      errors.push(`${partLabel}: missing.`);
      continue;
    }
    if (typeof part.path !== 'string' || !part.path.startsWith('/ai/models/')) {
      errors.push(`${partLabel}: path must be under /ai/models/.`);
    } else if (part.path.split('/').includes('..')) {
      errors.push(`${partLabel}: path must not contain "..".`);
    }
    if (!Number.isInteger(part.bytes) || part.bytes <= 0) {
      errors.push(`${partLabel}: invalid size ${part.bytes}.`);
    } else {
      if (part.bytes >= maxPartBytes) {
        errors.push(
          `${partLabel}: ${part.bytes} bytes is not under 25 MiB (${maxPartBytes} bytes).`,
        );
      }
      if (entry.parts.length > 1 && index < entry.parts.length - 1 && part.bytes !== chunkBytes) {
        errors.push(`${partLabel}: non-final chunk must be ${chunkBytes} bytes.`);
      }
      if (entry.parts.length > 1 && index === entry.parts.length - 1 && part.bytes > chunkBytes) {
        errors.push(`${partLabel}: final chunk is larger than the chunk size.`);
      }
      total += part.bytes;
    }
    if (!SHA256_PATTERN.test(part.sha256 ?? '')) {
      errors.push(`${partLabel}: invalid SHA-256.`);
    }
  }
  if (Number.isInteger(entry.bytes) && total !== entry.bytes) {
    errors.push(`${label}: part sizes sum to ${total}, expected ${entry.bytes}.`);
  }
  if (entry.bytes > maxPartBytes && entry.parts.length === 1) {
    errors.push(`${label}: files over 25 MiB must be split into chunks.`);
  }
  if (entry.bytes <= maxPartBytes && entry.parts.length > 1) {
    errors.push(`${label}: files within the 25 MiB limit should not be split.`);
  }
  return errors;
}

/** Validate a full model asset manifest (used by tests and tooling parity checks). */
export function validateModelAssetManifest(manifest: ModelAssetManifest): string[] {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') return ['Model manifest is missing.'];
  if (manifest.manifestVersion !== 1) {
    errors.push(`Unsupported model manifest version: ${manifest.manifestVersion}.`);
  }
  if (!Number.isInteger(manifest.chunkBytes) || manifest.chunkBytes <= 0) {
    errors.push(`Invalid chunk size: ${manifest.chunkBytes}.`);
  }
  if (manifest.maxPartBytes !== MAX_ASSET_PART_BYTES) {
    errors.push(`Model manifest maxPartBytes must be ${MAX_ASSET_PART_BYTES}.`);
  }
  if (!Array.isArray(manifest.models) || manifest.models.length === 0) {
    errors.push('Model manifest has no models.');
    return errors;
  }
  const seen = new Set<string>();
  for (const entry of manifest.models) {
    if (seen.has(entry.id)) errors.push(`Duplicate model id: ${entry.id}.`);
    seen.add(entry.id);
    errors.push(...validateModelAssetEntry(entry, manifest.chunkBytes, manifest.maxPartBytes));
  }
  return errors;
}
