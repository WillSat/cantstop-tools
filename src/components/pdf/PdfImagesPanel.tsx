import { useState } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { FileDropzone } from '../common/FileDropzone';
import { PdfPasswordDialog } from './PdfPasswordDialog';
import { useToast } from '../ui/Toast';
import {
  ChevronDownIcon,
  CloseIcon,
  DownloadIcon,
  FileTextIcon,
  SpinnerIcon,
  TrashIcon,
} from '../icons';
import {
  buildEditedPdf,
  decryptPdf,
  fileToBytes,
  inspectPdf,
  isImageFile,
  loadImageFile,
  MAX_IMAGES,
  pdfToImagesZip,
  type PdfImageFile,
  type PdfInfo,
  type PdfPageSpec,
} from '../../lib/pdf';
import { t } from '../../lib/i18n';
import { baseName, formatBytes, todayStamp, triggerDownload, uid } from '../../lib/utils';

const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/avif';

function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      <div className="border-b border-line px-4 py-3.5 sm:px-5">
        <h2 className="text-[13px] font-medium text-ink">{title}</h2>
        {description ? (
          <p className="mt-1 text-[10.5px] leading-relaxed text-faint">{description}</p>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function PdfImagesPanel() {
  const toast = useToast();
  const [images, setImages] = useState<PdfImageFile[]>([]);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [imagesProgress, setImagesProgress] = useState<string | null>(null);
  const [imagesError, setImagesError] = useState<string | null>(null);

  const [pdfInfo, setPdfInfo] = useState<PdfInfo | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ bytes: Uint8Array; fileName: string } | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const addImages = async (files: File[]) => {
    const valid = files.filter(isImageFile);
    if (valid.length === 0) {
      setImagesError(t('Please choose image files.', '请选择图片文件。'));
      return;
    }
    if (images.length + valid.length > MAX_IMAGES) {
      setImagesError(
        t(
          `You can merge up to ${MAX_IMAGES} images at once.`,
          `一次最多合并 ${MAX_IMAGES} 张图片。`,
        ),
      );
      return;
    }

    setImagesBusy(true);
    setImagesError(null);
    const loadedImages: PdfImageFile[] = [];
    for (let index = 0; index < valid.length; index += 1) {
      setImagesProgress(
        t(
          `Reading image ${index + 1}/${valid.length}`,
          `正在读取图片 ${index + 1}/${valid.length}`,
        ),
      );
      const loaded = await loadImageFile(valid[index]);
      if (loaded.ok) loadedImages.push(loaded.value);
      else {
        setImagesError(`${valid[index].name}: ${t(loaded.error.en, loaded.error.zh)}`);
        break;
      }
    }
    if (loadedImages.length > 0) setImages((current) => [...current, ...loadedImages]);
    setImagesBusy(false);
    setImagesProgress(null);
  };

  const moveImage = (index: number, delta: number) => {
    setImages((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const removeImage = (index: number) => {
    setImages((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const mergeImages = async () => {
    if (images.length === 0) return;
    setImagesBusy(true);
    setImagesError(null);
    const specs: PdfPageSpec[] = images.map((image) => ({
      id: uid(),
      kind: 'image',
      image: {
        bytes: image.bytes,
        mime: image.mime,
        width: image.width,
        height: image.height,
      },
      rotation: 0,
      mirrored: false,
      blackWhite: false,
    }));
    const result = await buildEditedPdf([], specs, undefined, (done, total) => {
      setImagesProgress(t(`Building PDF ${done}/${total}`, `正在生成 PDF ${done}/${total}`));
    });
    if (result.ok) {
      triggerDownload(
        new Blob([result.value as unknown as BlobPart], { type: 'application/pdf' }),
        `images-${todayStamp()}.pdf`,
      );
      toast.push(t('Images merged into a PDF.', '图片已合并为 PDF。'), 'success');
    } else {
      setImagesError(t(result.error.en, result.error.zh));
    }
    setImagesBusy(false);
    setImagesProgress(null);
  };

  const loadPdfFile = async (file: File) => {
    setPdfBusy(true);
    setPdfError(null);
    const bytes = await fileToBytes(file);
    const inspected = await inspectPdf(bytes, file.name);
    if (!inspected.ok) {
      setPdfError(t(inspected.error.en, inspected.error.zh));
      setPdfBusy(false);
      return;
    }
    if (inspected.value.encrypted) {
      setPending({ bytes, fileName: file.name });
      setPasswordError(null);
      setPasswordOpen(true);
      setPdfBusy(false);
      return;
    }
    setPdfInfo(inspected.value);
    setPdfBusy(false);
  };

  const submitPassword = async (password: string) => {
    if (!pending) return;
    setPasswordBusy(true);
    setPasswordError(null);
    const decrypted = await decryptPdf(pending.bytes, password);
    if (!decrypted.ok) {
      setPasswordError(t(decrypted.error.en, decrypted.error.zh));
      setPasswordBusy(false);
      return;
    }
    const inspected = await inspectPdf(decrypted.value, pending.fileName);
    if (!inspected.ok) {
      setPasswordError(t(inspected.error.en, inspected.error.zh));
      setPasswordBusy(false);
      return;
    }
    setPdfInfo(inspected.value);
    setPasswordOpen(false);
    setPasswordBusy(false);
    setPending(null);
  };

  const closePassword = () => {
    if (passwordBusy) return;
    setPasswordOpen(false);
    setPasswordError(null);
    setPending(null);
  };

  const exportPdfImages = async () => {
    if (!pdfInfo) return;
    setPdfBusy(true);
    setPdfError(null);
    const result = await pdfToImagesZip(pdfInfo.bytes, (done, total) => {
      setPdfProgress(t(`Rendering page ${done}/${total}`, `正在渲染第 ${done}/${total} 页`));
    });
    if (result.ok) {
      triggerDownload(
        new Blob([result.value as unknown as BlobPart], { type: 'application/zip' }),
        `${baseName(pdfInfo.fileName)}-images.zip`,
      );
      toast.push(t('PNG pages downloaded as a ZIP.', 'PNG 页面已打包下载。'), 'success');
    } else {
      setPdfError(t(result.error.en, result.error.zh));
    }
    setPdfBusy(false);
    setPdfProgress(null);
  };

  const resetPdf = () => {
    setPdfInfo(null);
    setPdfError(null);
    setPdfProgress(null);
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <Panel title={t('Images to PDF', '多图合并为 PDF')}>
        {images.length === 0 ? (
          <FileDropzone
            accept={IMAGE_ACCEPT}
            onFiles={(files) => void addImages(files)}
            disabled={imagesBusy}
            showPaste={false}
            formats="PNG · JPG · WEBP · AVIF"
          />
        ) : (
          <>
            <FileDropzone
              compact
              accept={IMAGE_ACCEPT}
              onFiles={(files) => void addImages(files)}
              disabled={imagesBusy}
              hint={t('Drag or click to add', '拖拽或点击添加')}
              showPaste={false}
            />
            <ul className="mt-3 flex-1 space-y-2">
              {images.map((image, index) => (
                <li
                  key={`${image.name}-${index}`}
                  className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-2 py-1.5"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sunken/40">
                    <img
                      src={image.thumbnailUrl}
                      alt=""
                      className="max-h-full max-w-full object-contain"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10.5px] text-ink" title={image.name}>
                      {image.name}
                    </p>
                    <p className="font-mono text-[8.5px] text-faint">
                      {image.width} × {image.height} · {formatBytes(image.size)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <IconButton
                      label={t('Move up', '上移')}
                      size="sm"
                      disabled={index === 0 || imagesBusy}
                      onClick={() => moveImage(index, -1)}
                    >
                      <ChevronDownIcon size={12} className="-rotate-180" />
                    </IconButton>
                    <IconButton
                      label={t('Move down', '下移')}
                      size="sm"
                      disabled={index === images.length - 1 || imagesBusy}
                      onClick={() => moveImage(index, 1)}
                    >
                      <ChevronDownIcon size={12} />
                    </IconButton>
                    <IconButton
                      label={t('Remove image', '移除图片')}
                      size="sm"
                      tone="danger"
                      disabled={imagesBusy}
                      onClick={() => removeImage(index)}
                    >
                      <TrashIcon size={12} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[9px] text-faint">
                {images.length} / {MAX_IMAGES}
              </span>
              <Button
                size="sm"
                icon={<DownloadIcon size={13} />}
                loading={imagesBusy}
                onClick={() => void mergeImages()}
                disabled={imagesBusy}
              >
                {t('Merge to PDF', '合并为 PDF')}
              </Button>
            </div>
          </>
        )}
        {imagesProgress ? (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 flex items-center gap-2 text-[10px] text-muted"
          >
            <SpinnerIcon size={12} className="text-accent" />
            {imagesProgress}
          </p>
        ) : null}
        {imagesError ? (
          <p
            role="alert"
            className="mt-2 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-[10.5px] leading-relaxed text-danger"
          >
            {imagesError}
          </p>
        ) : null}
      </Panel>

      <Panel
        title={t('PDF to images', 'PDF 分解为多图')}
        description={t(
          'Render every page as a PNG image and download them in a ZIP.',
          '把每一页渲染为 PNG 图片，并打包为 ZIP 下载。',
        )}
      >
        <FileDropzone
          compact
          accept="application/pdf,.pdf"
          multiple={false}
          showPaste={false}
          icon={<FileTextIcon size={15} />}
          title={t('Choose a PDF', '选择 PDF 文件')}
          draggingTitle={t('Drop the PDF here', '松开以读取 PDF')}
          chooseLabel={t('Choose a PDF', '选择 PDF')}
          hint={t('Drag or click to choose', '拖拽或点击选择')}
          disabled={pdfBusy}
          onFiles={(files) => {
            const file = files[0];
            if (file) void loadPdfFile(file);
          }}
        />
        {pdfInfo ? (
          <div className="mt-3 flex flex-wrap items-center gap-2.5 rounded-xl border border-line bg-surface px-2.5 py-2">
            <div className="flex min-w-[130px] flex-1 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-ink">
                <FileTextIcon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10.5px] text-ink" title={pdfInfo.fileName}>
                  {pdfInfo.fileName}
                </p>
                <p className="font-mono text-[8.5px] whitespace-nowrap text-faint">
                  {pdfInfo.pageCount} {t('pages', '页')} · {formatBytes(pdfInfo.fileSize)}
                </p>
              </div>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              <Button
                size="sm"
                icon={<DownloadIcon size={13} />}
                loading={pdfBusy}
                onClick={() => void exportPdfImages()}
                disabled={pdfBusy}
              >
                {t('Export PNGs', '导出 PNG')}
              </Button>
              <IconButton
                label={t('Remove PDF', '移除 PDF')}
                size="sm"
                disabled={pdfBusy}
                onClick={resetPdf}
              >
                <CloseIcon size={13} />
              </IconButton>
            </div>
          </div>
        ) : null}
        {pdfProgress ? (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 flex items-center gap-2 text-[10px] text-muted"
          >
            <SpinnerIcon size={12} className="text-accent" />
            {pdfProgress}
          </p>
        ) : null}
        {pdfError ? (
          <p
            role="alert"
            className="mt-2 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-[10.5px] leading-relaxed text-danger"
          >
            {pdfError}
          </p>
        ) : null}
      </Panel>

      <PdfPasswordDialog
        open={passwordOpen}
        busy={passwordBusy}
        error={passwordError}
        onSubmit={(password) => void submitPassword(password)}
        onClose={closePassword}
      />
    </div>
  );
}
