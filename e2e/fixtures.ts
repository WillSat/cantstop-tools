import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Tiny deterministic fixtures for E2E flows.
 *
 * - PNGs are generated at runtime (in a temp dir) so no large binary files are
 *   checked in: random-looking pixels make AVIF encoding slow enough to
 *   exercise the Stop/cancel path reliably.
 * - PDFs are embedded as base64: `sample.pdf` is a plain 2-page document;
 *   `locked.pdf` is the same content AES-256 encrypted with password
 *   `secret123` using `pdf-lib-encrypt` (needed for the password dialog test).
 */

export interface TempDir {
  dir: string;
  cleanup: () => void;
}

export function createTempDir(prefix = 'cantstop-e2e-'): TempDir {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return {
    dir,
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

const SAMPLE_PDF_BASE64 =
  'JVBERi0xLjcKJYGBgYEKCjcgMCBvYmoKPDwKL0ZpbHRlciAvRmxhdGVEZWNvZGUKL0xlbmd0aCAxMTEKPj4Kc3RyZWFtCnicHYo9CgJRDAb77xSpBTGJ+XkPFgtBsbARcgGRVRQtFPH8ujIMTDFPrAtME68LFrvx/hnf19NxntybNc7WSZnqDDWqPeS/ChmT/qwHBueQyHDlpSjHNkLZxaaO6NnS0lPDV1Q31AybwgFfZ1MZ+QplbmRzdHJlYW0KZW5kb2JqCgo5IDAgb2JqCjw8Ci9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9MZW5ndGggMTEyCj4+CnN0cmVhbQp4nB2KsQrCYAwG9zxFZkFM0uTLXxAHoeLgIuQFRKooOiji89vKLcdxL9oWCc+8r7Taj4/v+LmdT8s+3dAs0NiE60LmXAfS/6rswt3cn7QOgSIRJp2ZYAeYhLpODvTZ0jPSEBuuO9WChqIj/QBmTRn2CmVuZHN0cmVhbQplbmRvYmoKCjEwIDAgb2JqCjw8Ci9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9UeXBlIC9PYmpTdG0KL04gNwovRmlyc3QgMzkKL0xlbmd0aCA0MzgKPj4Kc3RyZWFtCnic1VNNa9wwEL3rV8yxPQR9rCzJYVnY7K5bKKEhCaS09ODYYuuwSMWWS/rvO2N5swQSCi09FDOWZuaN5o38LEGAgkLAApwGDUZZKMAJAwZKhzuQwlhYLhm//fndA7+q935g/EPXDvAFCwRcYwG9vzK+iWNIoNhqxU4VmzrVh7hnuRQkgY+Iqz62Y+N7WFa7qhLCCiGMRjNCqC2uG7QSTaGPOeVwj2b1bBizCyEWa8xV2YzNNZSfsMVcv8MVsYYw24zVLvtPfanXLp+hfsenXDF+GdttnTy82Z4roYxUUkutpVh8fovX0fs6xf93uIl/F8PrE9526eCP8xUSe8o8S0FcZOYy9aGzizmHprGvNthjPaZvpyvKR6yeC4h0Q+rpPYory4df+yGOfYN6IlwVMUOb9/7ww6euqc+sKB1egHUlKnlWHP/08f7BNxOU3N1jeneTaLgcoNilb7v6Ij6iuAU+SBNwFBL3OoSYSPST0ENCNuTZWfx/T7m0WhmnCuPwt/tzyvg1J9qvUy5fokyEGL8Z79PkUlAyflEPfqJ64okkQhPbLuyB33VhHYbuGPg3J/4Cs3koIAplbmRzdHJlYW0KZW5kb2JqCgoxMSAwIG9iago8PAovU2l6ZSAxMgovUm9vdCAyIDAgUgovSW5mbyAzIDAgUgovRmlsdGVyIC9GbGF0ZURlY29kZQovVHlwZSAvWFJlZgovTGVuZ3RoIDQ4Ci9XIFsgMSAyIDIgXQovSW5kZXggWyAwIDEyIF0KPj4Kc3RyZWFtCnicJcmxFQAQEETBvw6BSMsaUY+ujn2SSQbILAwwMsWEqaaJ+beLA9J6xIYLkTMEZwplbmRzdHJlYW0KZW5kb2JqCgpzdGFydHhyZWYKOTI2CiUlRU9G';
const LOCKED_PDF_BASE64 =
  'JVBERi0xLjcKJYGBgYEKCjEgMCBvYmoKPDwKL1R5cGUgL1BhZ2VzCi9LaWRzIFsgNCAwIFIgXQovQ291bnQgMQo+PgplbmRvYmoKCjIgMCBvYmoKPDwKL1R5cGUgL0NhdGFsb2cKL1BhZ2VzIDEgMCBSCj4+CmVuZG9iagoKMyAwIG9iago8PAovUHJvZHVjZXIgPDU3ZmJkMmE3OWUyN2I5YzI3YTAwZjRjYTAxZmEwYWVlZjhhYjA1NWRhMjE1YWY3YzY3ZDZhZWIxZGYwZmY4NjFiOGRmMDZlMDlhMTdjYzllOWY2Y2Q4YzU3OTY5Y2ZlN2RjYmU5MzZjNzU4NWUwMTE2YWU3ZjA1OGFlZjk2ZTQ0YjkzOTY0NjNkZTU5YjE4MTA2ZTM1MzcxNDAyZmQ2YjFlYzVhMjdjNTI1YWE0MWU0MGYyNWYxMDBhMGEyZGVkYTllZjNlMWE5ZTMzM2JmODM3NDJlZjJkZDA2NDdjMjgyPgovTW9kRGF0ZSA8MjIxN2IwMTFiOGRkYWYwZDJjOWY5Y2Y1MmMyZGQwZmVlYTZlYjU3NTY4NTgxZTVmYjA3MDcxYTMwMzdiM2IyMjYwOTgwNGEzMjVmM2UwNTMyM2ZkMDViOTgxNTJlYTc1PgovQ3JlYXRvciA8OTJkMzBhZDcyZDBiZDc1NjlhNDVmNDVkMzE3NjFkMWVkZWZlZjVlNGJhNmQxMDNlOWYyODIyZjFjNTIxNjY2M2VhMzEyNDc2MWRlZGU4YTQ3YzNiM2FkZGU3ZDU2NTAxMjRlMDZhNzBmNzg5OTMyODU0YWIzZmIxMDQzOGYxNWFhM2Q4ODI4YmQxZWU0NjFmZjY0ZTY4YmRlODMwMTRhMWY1YTM4NWFlYWMyYmM0ZDZmMjE1ZmRiMDI4YzdlZmQ4MGRhZWNlZDBkYTUyMjI2ZWI3OTBjYWNhOWQ3MDUwOGY+Ci9DcmVhdGlvbkRhdGUgPDIwYzM2OWM4MDEzOTdkNjc3NmVhZDY1NDQxNWI0Nzc2MzQ4NzMyY2NjZTEzMDM1ODE2ZGVjZDQ5NzI3MGQxYzdkZTRiZjMxMWViNWY0NDYxNmE3MWEzZjAzNzlkMjJmYz4KL1RpdGxlIDw1ZjkzMGZkNDY3MmRlYTE0ZGYzMTlmZjhjY2NmMzAwNjhjYWZiYzk4YTllZWQ2ZWFiMmJlYjhjYjU4NDJlNDk4M2NhMjAyZTU0ZDQxY2ZkZDA3ZTk2MDdjYTdjYzVjMDE+Cj4+CmVuZG9iagoKNCAwIG9iago8PAovVHlwZSAvUGFnZQovUGFyZW50IDEgMCBSCi9SZXNvdXJjZXMgPDwKL0ZvbnQgPDwKL0hlbHZldGljYS03MDk4NDgwNzg5IDUgMCBSCj4+Ci9YT2JqZWN0IDw8Cj4+Ci9FeHRHU3RhdGUgPDwKPj4KPj4KL01lZGlhQm94IFsgMCAwIDQwMCAzMDAgXQovQW5ub3RzIFsgXQovQ29udGVudHMgWyA2IDAgUiBdCj4+CmVuZG9iagoKNSAwIG9iago8PAovVHlwZSAvRm9udAovU3VidHlwZSAvVHlwZTEKL0Jhc2VGb250IC9IZWx2ZXRpY2EKL0VuY29kaW5nIC9XaW5BbnNpRW5jb2RpbmcKPj4KZW5kb2JqCgo2IDAgb2JqCjw8Ci9GaWx0ZXIgL0ZsYXRlRGVjb2RlCi9MZW5ndGggMTI4Cj4+CnN0cmVhbQoFkudXmnAy7fJrku2TSLXepfdQ7PO9DKLlBSV9llpqQJXKLtt24/opgFjDRlkxCwtXRNsSNfuJsHmi4oWxioP6S12nZpysSAPz9pLLfHN543CMkQELvyuOABmeTcUSV2zGz/HrfTyEuKPEVVOnl9I/2eJ2JtUR+u7foeSu/2GluQplbmRzdHJlYW0KZW5kb2JqCgo3IDAgb2JqCjw8Ci9GaWx0ZXIgL1N0YW5kYXJkCi9WIDUKL1IgNgovTGVuZ3RoIDI1NgovQ0YgPDwKL1N0ZENGIDw8Ci9DRk0gL0FFU1YzCi9BdXRoRXZlbnQgL0RvY09wZW4KL0xlbmd0aCAzMgo+Pgo+PgovU3RtRiAvU3RkQ0YKL1N0ckYgL1N0ZENGCi9QIC00Ci9PIDxlMWFhYzY2NzdjYjkyNGEyZjM0OGQ0MmRkMDYzYzJkZjU0YjUxYmJmMDYwZWVhZWVhZDJlNzY1NDc3M2NiNDNiNTIwMzc1MTJlZWMzYmZhN2M4MzBiMzQyYTMwNDQyM2Y+Ci9VIDwzNDFmMTEyNzViMTg5NjYxMGRkNjgwZTc2NTM3MGIzNzU4OTQ1MWFiZGZiMzE1YTExMDNiOThjNjc4NTU3MDk1YzlmNjRkYzVjZWU4NmMzYjFhMzg2MWIyZjMxNjk0Y2I+Ci9PRSA8MTRmZGRkZjU2MjdiYTg3NWU3MjNmMmZiMDQxZmI1NWJjMjQ3MzJlY2VkNjk3ZDVhYTQ5MDRhMzQ1NGRiYWVlND4KL1VFIDw5ZGVlMWYxZDJhZGZiNjhiZjhlMDcwM2I2MThhMGIzZWM2MzcyYjEwZWJhZWViYjlkZWVhMWRjYjFhMjgxNzYxPgovUGVybXMgPGY4YzZiZDRkMWZiOTA5ODQwYjhmMWVhYzgwYTkwOWE1PgovRW5jcnlwdE1ldGFkYXRhIHRydWUKPj4KZW5kb2JqCgp4cmVmCjAgOAowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMTYgMDAwMDAgbiAKMDAwMDAwMDA3NiAwMDAwMCBuIAowMDAwMDAwMTI2IDAwMDAwIG4gCjAwMDAwMDA5NDggMDAwMDAgbiAKMDAwMDAwMTE0MyAwMDAwMCBuIAowMDAwMDAxMjQxIDAwMDAwIG4gCjAwMDAwMDE0NDIgMDAwMDAgbiAKCnRyYWlsZXIKPDwKL1NpemUgOAovUm9vdCAyIDAgUgovRW5jcnlwdCA3IDAgUgovSW5mbyAzIDAgUgovSUQgWyA8ODgzNTJiM2FkODc0ZDE5ZTUxNjc5M2RhZmM3OWZhMzQ+IDw4ODM1MmIzYWQ4NzRkMTllNTE2NzkzZGFmYzc5ZmEzND4gXQo+PgoKc3RhcnR4cmVmCjIwMTIKJSVFT0Y=';

export interface PdfFixtures {
  samplePdf: string;
  lockedPdf: string;
}

export function writePdfFixtures(dir: string): PdfFixtures {
  const samplePdf = path.join(dir, 'sample.pdf');
  const lockedPdf = path.join(dir, 'locked.pdf');
  fs.writeFileSync(samplePdf, Buffer.from(SAMPLE_PDF_BASE64, 'base64'));
  fs.writeFileSync(lockedPdf, Buffer.from(LOCKED_PDF_BASE64, 'base64'));
  return { samplePdf, lockedPdf };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let k = 0; k < 8; k += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBytes = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

/** Write a deterministic RGB noise PNG (8-bit, no alpha, filter 0). */
export function writeNoisePng(filePath: string, width: number, height: number, seed: number): void {
  const stride = width * 3 + 1;
  const raw = Buffer.allocUnsafe(stride * height);
  let state = seed >>> 0;
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 1; x < stride; x += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      raw[rowStart + x] = (state >>> 16) & 0xff;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: truecolour (RGB)
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 1 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

/** Write a tiny valid 64×64 PNG for the super-resolution / quick-upload paths. */
export function writeSmallPng(filePath: string, width = 64, height = 64): void {
  const stride = width * 3 + 1;
  const raw = Buffer.allocUnsafe(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + 1 + x * 3;
      raw[offset] = (x * 4) & 0xff;
      raw[offset + 1] = (y * 4) & 0xff;
      raw[offset + 2] = 200;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}
