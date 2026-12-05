import { detectSourceFormat, type OutputFormat } from '../formats';

interface Metadata {
  exif?: Uint8Array;
  xmp?: Uint8Array;
}

const JPEG_EXIF_SIGNATURE = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0, 0]); // "Exif\0\0"
const JPEG_XMP_SIGNATURE = new Uint8Array([
  0x68, 0x74, 0x74, 0x70, 0x3a, 0x2f, 0x2f, 0x6e, 0x73, 0x2e, 0x61, 0x64, 0x6f, 0x62, 0x65,
  0x2e, 0x63, 0x6f, 0x6d, 0x2f, 0x78, 0x61, 0x70, 0x2f, 0x31, 0x2e, 0x30, 0x2f, 0,
]); // "http://ns.adobe.com/xap/1.0/\0"
const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const XMP_KEYWORD = 'XML:com.adobe.xmp';

function readU16(bytes: Uint8Array, offset: number, littleEndian = false): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(
    offset,
    littleEndian,
  );
}

function readU32(bytes: Uint8Array, offset: number, littleEndian = false): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
    offset,
    littleEndian,
  );
}

function writeU16(
  bytes: Uint8Array,
  offset: number,
  value: number,
  littleEndian = false,
): void {
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint16(
    offset,
    value,
    littleEndian,
  );
}

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((value, index) => bytes[index] === value);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function ascii(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

function jpegMetadataSegments(bytes: Uint8Array): Array<{ marker: number; payload: Uint8Array }> {
  const segments: Array<{ marker: number; payload: Uint8Array }> = [];
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return segments;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xda || marker === 0xd9) break;
    if (offset + 2 > bytes.length) break;
    const length = readU16(bytes, offset);
    if (length < 2 || offset + length > bytes.length) break;
    segments.push({
      marker,
      payload: bytes.subarray(offset + 2, offset + length),
    });
    offset += length;
  }
  return segments;
}

function parseExifFromJpeg(bytes: Uint8Array): Uint8Array | undefined {
  for (const segment of jpegMetadataSegments(bytes)) {
    if (segment.marker !== 0xe1) continue;
    if (startsWith(segment.payload, JPEG_EXIF_SIGNATURE)) {
      return segment.payload.slice(JPEG_EXIF_SIGNATURE.length);
    }
    if (startsWith(segment.payload, JPEG_XMP_SIGNATURE)) continue;
  }
  return undefined;
}

function parseXmpFromJpeg(bytes: Uint8Array): Uint8Array | undefined {
  for (const segment of jpegMetadataSegments(bytes)) {
    if (segment.marker !== 0xe1) continue;
    if (startsWith(segment.payload, JPEG_XMP_SIGNATURE)) {
      return segment.payload.slice(JPEG_XMP_SIGNATURE.length);
    }
  }
  return undefined;
}

function pngChunks(bytes: Uint8Array): Array<{ type: string; data: Uint8Array; start: number; end: number }> {
  if (!startsWith(bytes, PNG_SIGNATURE)) return [];
  const chunks: Array<{ type: string; data: Uint8Array; start: number; end: number }> = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readU32(bytes, offset);
    const type = new TextDecoder().decode(bytes.subarray(offset + 4, offset + 8));
    const start = offset;
    const end = offset + 12 + length;
    if (end > bytes.length) break;
    chunks.push({
      type,
      data: bytes.subarray(offset + 8, offset + 8 + length),
      start,
      end,
    });
    offset = end;
    if (type === 'IEND') break;
  }
  return chunks;
}

function parseExifFromPng(bytes: Uint8Array): Uint8Array | undefined {
  return pngChunks(bytes).find((chunk) => chunk.type === 'eXIf')?.data;
}

function parseXmpFromPng(bytes: Uint8Array): Uint8Array | undefined {
  for (const chunk of pngChunks(bytes)) {
    if (chunk.type !== 'iTXt') continue;
    const nullIndex = chunk.data.indexOf(0);
    if (nullIndex < 0) continue;
    const keyword = new TextDecoder().decode(chunk.data.subarray(0, nullIndex));
    if (keyword !== XMP_KEYWORD) continue;
    const compressionFlag = chunk.data[nullIndex + 1];
    const compressionMethod = chunk.data[nullIndex + 2];
    if (compressionFlag !== 0 || compressionMethod !== 0) continue;
    let offset = nullIndex + 3;
    // Skip the language tag and translated keyword, each terminated by NUL.
    for (let index = 0; index < 2; index += 1) {
      const next = chunk.data.indexOf(0, offset);
      if (next < 0) return undefined;
      offset = next + 1;
    }
    return chunk.data.slice(offset);
  }
  return undefined;
}

function riffChunks(bytes: Uint8Array): Array<{ type: string; data: Uint8Array }> {
  if (
    bytes.length < 12 ||
    new TextDecoder().decode(bytes.subarray(0, 4)) !== 'RIFF' ||
    new TextDecoder().decode(bytes.subarray(8, 12)) !== 'WEBP'
  ) {
    return [];
  }
  const chunks: Array<{ type: string; data: Uint8Array }> = [];
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = new TextDecoder().decode(bytes.subarray(offset, offset + 4));
    const length = readU32(bytes, offset + 4, true);
    if (offset + 8 + length > bytes.length) break;
    chunks.push({ type, data: bytes.subarray(offset + 8, offset + 8 + length) });
    offset += 8 + length + (length & 1);
  }
  return chunks;
}

function normalizeExifOrientation(exif: Uint8Array): Uint8Array {
  const copy = exif.slice();
  if (copy.length < 8) return copy;
  const little = copy[0] === 0x49 && copy[1] === 0x49;
  const big = copy[0] === 0x4d && copy[1] === 0x4d;
  if (!little && !big) return copy;
  if (readU16(copy, 2, little) !== 42) return copy;
  const ifdOffset = readU32(copy, 4, little);
  if (ifdOffset + 2 > copy.length) return copy;
  const count = readU16(copy, ifdOffset, little);
  for (let index = 0; index < count; index += 1) {
    const entry = ifdOffset + 2 + index * 12;
    if (entry + 12 > copy.length) break;
    if (readU16(copy, entry, little) !== 0x0112) continue;
    const type = readU16(copy, entry + 2, little);
    const valueCount = readU32(copy, entry + 4, little);
    if (type === 3 && valueCount === 1) writeU16(copy, entry + 8, 1, little);
    break;
  }
  return copy;
}

function extractMetadata(sourceBytes: Uint8Array, sourceFormat: string): Metadata {
  if (sourceFormat === 'jpg') {
    return {
      exif: parseExifFromJpeg(sourceBytes),
      xmp: parseXmpFromJpeg(sourceBytes),
    };
  }
  if (sourceFormat === 'png') {
    return {
      exif: parseExifFromPng(sourceBytes),
      xmp: parseXmpFromPng(sourceBytes),
    };
  }
  if (sourceFormat === 'webp') {
    const chunks = riffChunks(sourceBytes);
    const exifChunk = chunks.find((chunk) => chunk.type === 'EXIF')?.data;
    return {
      exif: exifChunk
        ? startsWith(exifChunk, JPEG_EXIF_SIGNATURE)
          ? exifChunk.slice(JPEG_EXIF_SIGNATURE.length)
          : exifChunk
        : undefined,
      xmp: chunks.find((chunk) => chunk.type === 'XMP ')?.data,
    };
  }
  return {};
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array | null {
  const length = payload.length + 2;
  if (length > 65535) return null;
  const output = new Uint8Array(4 + payload.length);
  output[0] = 0xff;
  output[1] = marker;
  output[2] = (length >> 8) & 0xff;
  output[3] = length & 0xff;
  output.set(payload, 4);
  return output;
}

function injectJpegMetadata(buffer: Uint8Array, metadata: Metadata): Uint8Array {
  if (buffer.length < 2 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return buffer;
  const parts: Uint8Array[] = [];
  if (metadata.exif && metadata.exif.length > 0) {
    const segment = jpegSegment(0xe1, concatBytes([JPEG_EXIF_SIGNATURE, metadata.exif]));
    if (segment) parts.push(segment);
  }
  if (metadata.xmp && metadata.xmp.length > 0) {
    const segment = jpegSegment(0xe1, concatBytes([JPEG_XMP_SIGNATURE, metadata.xmp]));
    if (segment) parts.push(segment);
  }
  if (parts.length === 0) return buffer;
  return concatBytes([buffer.subarray(0, 2), ...parts, buffer.subarray(2)]);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type);
  const output = new Uint8Array(12 + data.length);
  const view = new DataView(output.buffer);
  view.setUint32(0, data.length);
  output.set(typeBytes, 4);
  output.set(data, 8);
  view.setUint32(8 + data.length, crc32(concatBytes([typeBytes, data])));
  return output;
}

function injectPngMetadata(buffer: Uint8Array, metadata: Metadata): Uint8Array {
  if (!startsWith(buffer, PNG_SIGNATURE)) return buffer;
  const chunks = pngChunks(buffer);
  const idat = chunks.find((chunk) => chunk.type === 'IDAT');
  if (!idat) return buffer;
  const parts: Uint8Array[] = [];
  if (metadata.exif && metadata.exif.length > 0) {
    parts.push(pngChunk('eXIf', metadata.exif));
  }
  if (metadata.xmp && metadata.xmp.length > 0) {
    const data = concatBytes([
      ascii(XMP_KEYWORD),
      new Uint8Array([0, 0, 0, 0, 0]),
      metadata.xmp,
    ]);
    parts.push(pngChunk('iTXt', data));
  }
  if (parts.length === 0) return buffer;
  return concatBytes([
    buffer.subarray(0, idat.start),
    ...parts,
    buffer.subarray(idat.start),
  ]);
}

/**
 * Carry EXIF/XMP metadata from a supported source into a JPG or PNG export.
 * Pixel data is decoded upright, so the EXIF orientation tag is normalized to
 * 1 to avoid double rotation in viewers. Color profiles are not copied because
 * the converter normalizes pixels to sRGB.
 */
export async function preserveImageMetadata(
  file: File,
  encoded: ArrayBuffer,
  outputFormat: OutputFormat,
): Promise<ArrayBuffer> {
  if (outputFormat !== 'jpg' && outputFormat !== 'png') return encoded;
  const sourceFormat = detectSourceFormat(file);
  if (!['jpg', 'png', 'webp'].includes(sourceFormat)) return encoded;

  try {
    const source = new Uint8Array(await file.arrayBuffer());
    const metadata = extractMetadata(source, sourceFormat);
    const normalized: Metadata = {
      exif: metadata.exif ? normalizeExifOrientation(metadata.exif) : undefined,
      xmp: metadata.xmp,
    };
    if (!normalized.exif && !normalized.xmp) return encoded;
    const buffer = new Uint8Array(encoded);
    const output =
      outputFormat === 'jpg'
        ? injectJpegMetadata(buffer, normalized)
        : injectPngMetadata(buffer, normalized);
    return output.buffer.slice(
      output.byteOffset,
      output.byteOffset + output.byteLength,
    ) as ArrayBuffer;
  } catch {
    return encoded;
  }
}
