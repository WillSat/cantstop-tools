import { zip } from 'fflate';
import { baseName } from './utils';

export interface ZipEntry {
  name: string;
  blob: Blob;
}

function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let index = 2;
  let candidate = `${stem}-${index}${ext}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${stem}-${index}${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export async function createImagesZip(entries: ZipEntry[]): Promise<Blob> {
  const payload: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const entry of entries) {
    const bytes = new Uint8Array(await entry.blob.arrayBuffer());
    payload[uniqueName(baseName(entry.name) + extensionOf(entry.name), used)] = bytes;
  }

  return new Promise<Blob>((resolve, reject) => {
    zip(payload, { level: 0 }, (error, data) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(new Blob([data as BlobPart], { type: 'application/zip' }));
    });
  });
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot) : '';
}
