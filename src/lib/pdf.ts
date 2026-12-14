import * as pdfLib from 'pdf-lib';
import { degrees } from 'pdf-lib';
import { configure, lock, unlockInPlace } from 'pdf-lib-encrypt';
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { zipSync } from 'fflate';

configure(pdfLib);
pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_PDF_BYTES = 100 * 1024 * 1024;
export const MAX_PDF_PAGES = 100;
export const MAX_IMAGES = 50;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

const A4 = { width: 595.28, height: 841.89 } as const;

export interface PdfMessage {
  en: string;
  zh: string;
}

export type PdfResult<T> = { ok: true; value: T } | { ok: false; error: PdfMessage };

export interface PdfMetadata {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
}

export interface PdfInfo {
  bytes: Uint8Array;
  fileName: string;
  fileSize: number;
  pageCount: number;
  encrypted: boolean;
  metadata: PdfMetadata;
}

export interface PdfThumbnail {
  url: string;
  width: number;
  height: number;
}

export interface PdfImageData {
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
}

export interface PdfImageFile extends PdfImageData {
  name: string;
  size: number;
  thumbnailUrl: string;
}

export interface PdfSource {
  id: string;
  bytes: Uint8Array;
  fileName: string;
  pageCount: number;
}

export interface PdfPageSpec {
  id: string;
  kind: 'pdf' | 'image';
  sourceId?: string;
  pageIndex?: number;
  image?: PdfImageData;
  rotation: number;
  mirrored: boolean;
  blackWhite: boolean;
}

function message(en: string, zh: string): PdfMessage {
  return { en, zh };
}

function fail<T>(en: string, zh: string): PdfResult<T> {
  return { ok: false, error: message(en, zh) };
}

export async function fileToBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export function isImageFile(file: File): boolean {
  return /^image\//.test(file.type) || /\.(png|jpe?g|webp|avif)$/i.test(file.name);
}

function metadataFromDoc(doc: pdfLib.PDFDocument): PdfMetadata {
  const metadata: PdfMetadata = {};
  if (doc.getTitle()) metadata.title = doc.getTitle();
  if (doc.getAuthor()) metadata.author = doc.getAuthor();
  if (doc.getSubject()) metadata.subject = doc.getSubject();
  if (doc.getKeywords()) metadata.keywords = doc.getKeywords();
  if (doc.getCreator()) metadata.creator = doc.getCreator();
  if (doc.getProducer()) metadata.producer = doc.getProducer();
  try {
    const created = doc.getCreationDate();
    if (created) metadata.creationDate = created;
  } catch {
    // Some malformed date values are not parseable.
  }
  try {
    const modified = doc.getModificationDate();
    if (modified) metadata.modificationDate = modified;
  } catch {
    // Some malformed date values are not parseable.
  }
  return metadata;
}

export async function inspectPdf(bytes: Uint8Array, fileName: string): Promise<PdfResult<PdfInfo>> {
  if (bytes.byteLength === 0) {
    return fail('The PDF is empty.', 'PDF 内容为空。');
  }
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return fail(
      `The PDF is too large. The limit is ${Math.round(MAX_PDF_BYTES / 1024 / 1024)} MB.`,
      `PDF 过大，上限为 ${Math.round(MAX_PDF_BYTES / 1024 / 1024)} MB。`,
    );
  }

  try {
    const doc = await pdfLib.PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const encrypted = doc.isEncrypted;
    const pageCount = doc.getPageCount();
    if (pageCount > MAX_PDF_PAGES) {
      return fail(
        `The PDF has too many pages. The limit is ${MAX_PDF_PAGES}.`,
        `PDF 页数过多，上限为 ${MAX_PDF_PAGES} 页。`,
      );
    }
    if (!encrypted && pageCount === 0) {
      return fail('The PDF has no pages.', 'PDF 没有页面。');
    }
    return {
      ok: true,
      value: {
        bytes,
        fileName,
        fileSize: bytes.byteLength,
        pageCount,
        encrypted,
        metadata: encrypted ? {} : metadataFromDoc(doc),
      },
    };
  } catch {
    return fail(
      'Could not read this PDF. It may be damaged or unsupported.',
      '无法读取此 PDF，文件可能已损坏或不受支持。',
    );
  }
}

export async function decryptPdf(
  bytes: Uint8Array,
  password: string,
): Promise<PdfResult<Uint8Array>> {
  if (!password) {
    return fail('Enter the PDF password.', '请输入 PDF 密码。');
  }

  try {
    const doc = await pdfLib.PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    if (!doc.isEncrypted) {
      return fail('This PDF is not encrypted.', '此 PDF 未加密。');
    }
    await unlockInPlace(doc, password);
    const plain = await doc.save({ useObjectStreams: false });
    return { ok: true, value: plain };
  } catch (error) {
    const detail = error instanceof Error ? error.message : '';
    if (/wrong password/i.test(detail)) {
      return fail('Wrong password. Try again.', '密码错误，请重试。');
    }
    return fail(
      'Could not decrypt this PDF. It may use an unsupported encryption type.',
      '无法解密此 PDF，可能使用了不支持的加密类型。',
    );
  }
}

export async function encryptPdf(
  bytes: Uint8Array,
  password: string,
): Promise<PdfResult<Uint8Array>> {
  if (!password) {
    return fail('Enter a password to protect the PDF.', '请输入用于保护 PDF 的密码。');
  }

  try {
    const doc = await pdfLib.PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    if (doc.isEncrypted) {
      return fail('This PDF is already encrypted.', '此 PDF 已经加密。');
    }
    if (doc.getPageCount() === 0) {
      return fail('The PDF has no pages.', 'PDF 没有页面。');
    }
    const encrypted = await lock(bytes, password, { algo: 'aes256' });
    return { ok: true, value: encrypted };
  } catch {
    return fail('Could not encrypt this PDF.', '无法加密此 PDF。');
  }
}

async function openPdfJs(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const task = pdfjs.getDocument({
    data: bytes.slice(),
    disableAutoFetch: true,
    disableStream: true,
  });
  return task.promise;
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

function fillWhite(context: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  context.save();
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encoding failed'))),
      type,
      quality,
    );
  });
}

export async function renderThumbnails(
  bytes: Uint8Array,
  pageCount: number,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfResult<PdfThumbnail[]>> {
  let doc: PDFDocumentProxy | null = null;
  try {
    doc = await openPdfJs(bytes);
    const thumbnails: PdfThumbnail[] = [];
    for (let index = 0; index < pageCount; index += 1) {
      const page = await doc.getPage(index + 1);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, 420 / Math.max(1, base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = makeCanvas(viewport.width, viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable');
      fillWhite(context, canvas);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      page.cleanup();
      thumbnails.push({
        url: canvas.toDataURL('image/jpeg', 0.8),
        width: base.width,
        height: base.height,
      });
      onProgress?.(index + 1, pageCount);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    return { ok: true, value: thumbnails };
  } catch {
    return fail('Could not render this PDF.', '无法渲染此 PDF。');
  } finally {
    if (doc) await doc.cleanup();
  }
}

async function renderProcessedPage(
  pdf: PDFDocumentProxy,
  pageIndex: number,
  rotation: number,
  mirrored: boolean,
  blackWhite: boolean,
): Promise<{ data: Uint8Array; width: number; height: number }> {
  const page: PDFPageProxy = await pdf.getPage(pageIndex + 1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.max(0.25, Math.min(2.2, 1800 / Math.max(1, base.width, base.height)));
  const viewport = page.getViewport({ scale });
  const source = makeCanvas(viewport.width, viewport.height);
  const sourceContext = source.getContext('2d');
  if (!sourceContext) throw new Error('Canvas is unavailable');
  fillWhite(sourceContext, source);
  await page.render({ canvas: source, canvasContext: sourceContext, viewport }).promise;
  page.cleanup();

  const quarter = rotation % 180 !== 0;
  const output = makeCanvas(
    quarter ? source.height : source.width,
    quarter ? source.width : source.height,
  );
  const context = output.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  fillWhite(context, output);
  context.translate(output.width / 2, output.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.scale(mirrored ? -1 : 1, 1);
  context.drawImage(source, -source.width / 2, -source.height / 2);

  if (blackWhite) {
    const pixels = context.getImageData(0, 0, output.width, output.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const luminance = data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
      const value = luminance < 165 ? 0 : 255;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }

  const blob = await canvasToBlob(output, 'image/png');
  return {
    data: new Uint8Array(await blob.arrayBuffer()),
    width: output.width / scale,
    height: output.height / scale,
  };
}

async function processImage(
  image: PdfImageData,
  mirrored: boolean,
  blackWhite: boolean,
): Promise<PdfImageData> {
  if (!mirrored && !blackWhite) return image;

  const bitmap = await createImageBitmap(
    new Blob([image.bytes as unknown as BlobPart], { type: image.mime }),
  );
  const maxDimension = 3200;
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = makeCanvas(bitmap.width * scale, bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  fillWhite(context, canvas);
  context.translate(mirrored ? canvas.width : 0, 0);
  context.scale(mirrored ? -1 : 1, 1);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  if (blackWhite) {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let index = 0; index < data.length; index += 4) {
      const luminance = data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
      const value = luminance < 165 ? 0 : 255;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
  }

  const blob = await canvasToBlob(canvas, 'image/png');
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mime: 'image/png',
    width: canvas.width,
    height: canvas.height,
  };
}

export async function loadImageFile(file: File): Promise<PdfResult<PdfImageFile>> {
  if (!isImageFile(file)) {
    return fail('This file is not a supported image.', '此文件不是支持的图片格式。');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return fail(
      `Image is too large. The limit is ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB.`,
      `图片过大，上限为 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB。`,
    );
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDimension = 4000;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = makeCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    fillWhite(context, canvas);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const keepJpeg = file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name);
    const blob = await canvasToBlob(
      canvas,
      keepJpeg ? 'image/jpeg' : 'image/png',
      keepJpeg ? 0.92 : undefined,
    );
    const thumbScale = Math.min(1, 180 / Math.max(width, height));
    const thumbCanvas = makeCanvas(width * thumbScale, height * thumbScale);
    const thumbContext = thumbCanvas.getContext('2d');
    if (!thumbContext) throw new Error('Canvas is unavailable');
    fillWhite(thumbContext, thumbCanvas);
    thumbContext.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

    return {
      ok: true,
      value: {
        bytes: new Uint8Array(await blob.arrayBuffer()),
        mime: keepJpeg ? 'image/jpeg' : 'image/png',
        width,
        height,
        name: file.name,
        size: file.size,
        thumbnailUrl: thumbCanvas.toDataURL('image/jpeg', 0.75),
      },
    };
  } catch {
    return fail('Could not read this image.', '无法读取此图片。');
  }
}

function addImagePage(
  document: pdfLib.PDFDocument,
  image: PdfImageData,
  rotation: number,
): Promise<void> {
  return (async () => {
    const embedded =
      image.mime === 'image/jpeg'
        ? await document.embedJpg(image.bytes)
        : await document.embedPng(image.bytes);
    const landscape = embedded.width > embedded.height;
    const pageWidth = landscape ? A4.height : A4.width;
    const pageHeight = landscape ? A4.width : A4.height;
    const page = document.addPage([pageWidth, pageHeight]);
    const margin = 24;
    const scale = Math.min(
      (pageWidth - margin * 2) / embedded.width,
      (pageHeight - margin * 2) / embedded.height,
    );
    const width = embedded.width * scale;
    const height = embedded.height * scale;
    page.drawImage(embedded, {
      x: (pageWidth - width) / 2,
      y: (pageHeight - height) / 2,
      width,
      height,
    });
    if (rotation % 360 !== 0) page.setRotation(degrees(rotation % 360));
  })();
}

export async function buildEditedPdf(
  sources: PdfSource[],
  pages: PdfPageSpec[],
  metadata?: PdfMetadata,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfResult<Uint8Array>> {
  if (pages.length === 0) {
    return fail('The PDF needs at least one page.', 'PDF 至少需要一页。');
  }
  if (pages.length > MAX_PDF_PAGES) {
    return fail(
      `The PDF has too many pages. The limit is ${MAX_PDF_PAGES}.`,
      `PDF 页数过多，上限为 ${MAX_PDF_PAGES} 页。`,
    );
  }

  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const libDocs = new Map<string, pdfLib.PDFDocument>();
  const jsDocs = new Map<string, PDFDocumentProxy>();

  const getLibDoc = async (source: PdfSource) => {
    const existing = libDocs.get(source.id);
    if (existing) return existing;
    const doc = await pdfLib.PDFDocument.load(source.bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    libDocs.set(source.id, doc);
    return doc;
  };

  const getJsDoc = async (source: PdfSource) => {
    const existing = jsDocs.get(source.id);
    if (existing) return existing;
    const doc = await openPdfJs(source.bytes);
    jsDocs.set(source.id, doc);
    return doc;
  };

  const output = await pdfLib.PDFDocument.create();
  try {
    for (let index = 0; index < pages.length; index += 1) {
      const spec = pages[index];
      if (spec.kind === 'pdf') {
        const source = spec.sourceId ? sourceMap.get(spec.sourceId) : undefined;
        if (!source || spec.pageIndex === undefined) {
          return fail('A source PDF is missing.', '缺少源 PDF。');
        }
        const libDoc = await getLibDoc(source);
        if (spec.mirrored || spec.blackWhite) {
          const jsDoc = await getJsDoc(source);
          const processed = await renderProcessedPage(
            jsDoc,
            spec.pageIndex,
            spec.rotation,
            spec.mirrored,
            spec.blackWhite,
          );
          const image = await output.embedPng(processed.data);
          const page = output.addPage([processed.width, processed.height]);
          page.drawImage(image, {
            x: 0,
            y: 0,
            width: processed.width,
            height: processed.height,
          });
        } else {
          const [copied] = await output.copyPages(libDoc, [spec.pageIndex]);
          const page = output.addPage(copied);
          const baseRotation = page.getRotation().angle;
          page.setRotation(degrees((baseRotation + spec.rotation + 360) % 360));
        }
      } else {
        if (!spec.image) {
          return fail('An image page is missing its image.', '图片页面缺少图片数据。');
        }
        const processed =
          spec.mirrored || spec.blackWhite
            ? await processImage(spec.image, spec.mirrored, spec.blackWhite)
            : spec.image;
        await addImagePage(output, processed, spec.rotation);
      }
      onProgress?.(index + 1, pages.length);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }

    if (metadata) {
      if (metadata.title) output.setTitle(metadata.title);
      if (metadata.author) output.setAuthor(metadata.author);
      if (metadata.subject) output.setSubject(metadata.subject);
      if (metadata.keywords) output.setKeywords(metadata.keywords.split(/\s+/));
      if (metadata.creator) output.setCreator(metadata.creator);
      if (metadata.producer) output.setProducer(metadata.producer);
      if (metadata.creationDate) output.setCreationDate(metadata.creationDate);
      if (metadata.modificationDate) output.setModificationDate(metadata.modificationDate);
    }

    return { ok: true, value: await output.save() };
  } catch {
    return fail('Could not build the edited PDF.', '无法生成修改后的 PDF。');
  } finally {
    await Promise.all([...jsDocs.values()].map((doc) => doc.cleanup().catch(() => undefined)));
  }
}

export async function pdfToImagesZip(
  bytes: Uint8Array,
  onProgress?: (done: number, total: number) => void,
): Promise<PdfResult<Uint8Array>> {
  let doc: PDFDocumentProxy | null = null;
  try {
    doc = await openPdfJs(bytes);
    const files: Record<string, Uint8Array> = {};
    for (let index = 0; index < doc.numPages; index += 1) {
      const page = await doc.getPage(index + 1);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.max(0.25, Math.min(2.4, 2200 / Math.max(1, base.width, base.height)));
      const viewport = page.getViewport({ scale });
      const canvas = makeCanvas(viewport.width, viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas is unavailable');
      fillWhite(context, canvas);
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      page.cleanup();
      const blob = await canvasToBlob(canvas, 'image/png');
      files[`page-${String(index + 1).padStart(2, '0')}.png`] = new Uint8Array(
        await blob.arrayBuffer(),
      );
      onProgress?.(index + 1, doc.numPages);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    }
    return { ok: true, value: zipSync(files) };
  } catch {
    return fail('Could not export the PDF pages as images.', '无法把 PDF 页面导出为图片。');
  } finally {
    if (doc) await doc.cleanup();
  }
}
