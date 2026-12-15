import { useId, useMemo, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { IconButton } from '../ui/IconButton';
import { FileDropzone } from '../common/FileDropzone';
import {
  SpinnerIcon,
  CloseIcon,
  ContrastIcon,
  DownloadIcon,
  FileTextIcon,
  FlipHorizontalIcon,
  ImagePlusIcon,
  RotateCcwIcon,
  RotateCwIcon,
  TrashIcon,
  UploadIcon,
} from '../icons';
import { useToast } from '../ui/Toast';
import { PdfPasswordDialog } from './PdfPasswordDialog';
import {
  buildEditedPdf,
  decryptPdf,
  fileToBytes,
  inspectPdf,
  isImageFile,
  isPdfFile,
  loadImageFile,
  MAX_PDF_PAGES,
  renderThumbnails,
  type PdfInfo,
  type PdfMessage,
  type PdfPageSpec,
  type PdfSource,
} from '../../lib/pdf';
import { t, getLanguage } from '../../lib/i18n';
import { baseName, cn, formatBytes, triggerDownload, uid } from '../../lib/utils';

interface EditablePage extends PdfPageSpec {
  thumbnailUrl: string;
  name: string;
  width: number;
  height: number;
}

type LoadKind = 'read' | 'add' | 'images' | 'export';

interface PendingPdf {
  bytes: Uint8Array;
  fileName: string;
  mode: 'replace' | 'add';
}

function prettyDate(date?: Date): string {
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat(getLanguage() === 'zh' ? 'zh-CN' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return '—';
  }
}

function toEditablePages(
  info: PdfInfo,
  thumbnails: { url: string; width: number; height: number }[],
  sourceId: string,
): EditablePage[] {
  return thumbnails.map((thumbnail, index) => ({
    id: uid(),
    kind: 'pdf',
    sourceId,
    pageIndex: index,
    thumbnailUrl: thumbnail.url,
    name: info.fileName,
    width: thumbnail.width,
    height: thumbnail.height,
    rotation: 0,
    mirrored: false,
    blackWhite: false,
  }));
}

export function PdfPagesPanel() {
  const toast = useToast();
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const addPdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const selectionHintId = useId();

  const [info, setInfo] = useState<PdfInfo | null>(null);
  const [sources, setSources] = useState<PdfSource[]>([]);
  const [pages, setPages] = useState<EditablePage[]>([]);
  const [removed, setRemoved] = useState<{ pages: EditablePage[]; selected: Set<string> } | null>(
    null,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState<LoadKind | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPdf | null>(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const busy = loading !== null || passwordBusy;
  const selectedPages = useMemo(
    () => pages.filter((page) => selected.has(page.id)),
    [pages, selected],
  );
  const allSelected = pages.length > 0 && selected.size === pages.length;
  const allMirrored = selectedPages.length > 0 && selectedPages.every((page) => page.mirrored);
  const allBlackWhite = selectedPages.length > 0 && selectedPages.every((page) => page.blackWhite);

  const setFailure = (failure: PdfMessage) => setError(t(failure.en, failure.zh));

  const loadMain = async (nextInfo: PdfInfo, bytes: Uint8Array) => {
    setLoading('read');
    setProgress({ done: 0, total: nextInfo.pageCount });
    setError(null);
    const rendered = await renderThumbnails(bytes, nextInfo.pageCount, (done, total) =>
      setProgress({ done, total }),
    );
    if (!rendered.ok) {
      setFailure(rendered.error);
      setLoading(null);
      setProgress(null);
      return;
    }
    const sourceId = uid();
    setInfo(nextInfo);
    setSources([
      {
        id: sourceId,
        bytes,
        fileName: nextInfo.fileName,
        pageCount: nextInfo.pageCount,
      },
    ]);
    setRemoved(null);
    setPages(toEditablePages(nextInfo, rendered.value, sourceId));
    setSelected(new Set());
    setLoading(null);
    setProgress(null);
  };

  const addMain = async (nextInfo: PdfInfo, bytes: Uint8Array) => {
    const total = pages.length + nextInfo.pageCount;
    if (total > MAX_PDF_PAGES) {
      setError(
        t(
          `This would exceed the ${MAX_PDF_PAGES}-page limit.`,
          `合并后将超过 ${MAX_PDF_PAGES} 页上限。`,
        ),
      );
      setLoading(null);
      return;
    }

    setLoading('add');
    setProgress({ done: 0, total: nextInfo.pageCount });
    setError(null);
    const rendered = await renderThumbnails(bytes, nextInfo.pageCount, (done, totalPages) =>
      setProgress({ done, total: totalPages }),
    );
    if (!rendered.ok) {
      setFailure(rendered.error);
      setLoading(null);
      setProgress(null);
      return;
    }
    const sourceId = uid();
    setSources((current) => [
      ...current,
      {
        id: sourceId,
        bytes,
        fileName: nextInfo.fileName,
        pageCount: nextInfo.pageCount,
      },
    ]);
    setRemoved(null);
    setPages((current) => [...current, ...toEditablePages(nextInfo, rendered.value, sourceId)]);
    setLoading(null);
    setProgress(null);
  };

  const inspectFile = async (
    file: File,
    mode: 'replace' | 'add',
  ): Promise<{ bytes: Uint8Array; info: PdfInfo } | null> => {
    if (!isPdfFile(file)) {
      setError(t('Please choose a PDF file.', '请选择 PDF 文件。'));
      return null;
    }
    setLoading('read');
    setError(null);
    const bytes = await fileToBytes(file);
    const inspected = await inspectPdf(bytes, file.name);
    if (!inspected.ok) {
      setFailure(inspected.error);
      setLoading(null);
      return null;
    }
    if (inspected.value.encrypted) {
      setPending({ bytes, fileName: file.name, mode });
      setPasswordError(null);
      setPasswordOpen(true);
      setLoading(null);
      return null;
    }
    return { bytes, info: inspected.value };
  };

  const handlePdfFile = async (file: File) => {
    if (pages.length > 0) return;
    const next = await inspectFile(file, 'replace');
    if (next) await loadMain(next.info, next.bytes);
  };

  const handleAddPdf = async (file: File) => {
    const next = await inspectFile(file, 'add');
    if (next) await addMain(next.info, next.bytes);
  };

  const handleImages = async (files: File[]) => {
    const valid = files.filter(isImageFile);
    if (valid.length === 0) {
      setError(t('Please choose image files.', '请选择图片文件。'));
      return;
    }
    if (pages.length + valid.length > MAX_PDF_PAGES) {
      setError(
        t(
          `This would exceed the ${MAX_PDF_PAGES}-page limit.`,
          `添加后将超过 ${MAX_PDF_PAGES} 页上限。`,
        ),
      );
      return;
    }

    setLoading('images');
    setProgress({ done: 0, total: valid.length });
    setError(null);
    const added: EditablePage[] = [];
    const failures: string[] = [];
    for (let index = 0; index < valid.length; index += 1) {
      const loaded = await loadImageFile(valid[index]);
      if (loaded.ok) {
        added.push({
          id: uid(),
          kind: 'image',
          image: {
            bytes: loaded.value.bytes,
            mime: loaded.value.mime,
            width: loaded.value.width,
            height: loaded.value.height,
          },
          thumbnailUrl: loaded.value.thumbnailUrl,
          name: loaded.value.name,
          width: loaded.value.width,
          height: loaded.value.height,
          rotation: 0,
          mirrored: false,
          blackWhite: false,
        });
      } else {
        failures.push(`${valid[index].name}: ${t(loaded.error.en, loaded.error.zh)}`);
      }
      setProgress({ done: index + 1, total: valid.length });
    }
    if (added.length > 0) {
      setRemoved(null);
      setPages((current) => [...current, ...added]);
    }
    if (failures.length > 0) setError(failures[0]);
    setLoading(null);
    setProgress(null);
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
    const mode = pending.mode;
    setPasswordOpen(false);
    setPasswordBusy(false);
    setPending(null);
    if (mode === 'replace') {
      await loadMain(inspected.value, decrypted.value);
    } else {
      await addMain(inspected.value, decrypted.value);
    }
  };

  const closePassword = () => {
    if (passwordBusy) return;
    setPasswordOpen(false);
    setPasswordError(null);
    setPending(null);
  };

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(pages.map((page) => page.id)));
  };

  const updateSelected = (updater: (page: EditablePage) => EditablePage) => {
    setRemoved(null);
    setPages((current) => current.map((page) => (selected.has(page.id) ? updater(page) : page)));
  };

  const rotate = (delta: number) => {
    updateSelected((page) => ({
      ...page,
      rotation: (page.rotation + delta + 360) % 360,
    }));
  };

  const toggleMirror = () => {
    const nextValue = !allMirrored;
    updateSelected((page) => ({ ...page, mirrored: nextValue }));
  };

  const toggleBlackWhite = () => {
    const nextValue = !allBlackWhite;
    updateSelected((page) => ({ ...page, blackWhite: nextValue }));
  };

  const deleteSelected = () => {
    if (selected.size === 0) return;
    if (pages.length - selected.size < 1) {
      toast.push(t('Keep at least one page in the PDF.', 'PDF 至少需要保留一页。'), 'error');
      return;
    }
    setRemoved({ pages, selected });
    setPages((current) => current.filter((page) => !selected.has(page.id)));
    setSelected(new Set());
  };

  const exportPdf = async () => {
    if (!info || pages.length === 0) return;
    setLoading('export');
    setProgress({ done: 0, total: pages.length });
    setError(null);
    const specs: PdfPageSpec[] = pages.map((page) => ({
      id: page.id,
      kind: page.kind,
      sourceId: page.sourceId,
      pageIndex: page.pageIndex,
      image: page.image,
      rotation: page.rotation,
      mirrored: page.mirrored,
      blackWhite: page.blackWhite,
    }));
    const result = await buildEditedPdf(sources, specs, info.metadata, (done, total) =>
      setProgress({ done, total }),
    );
    if (result.ok) {
      triggerDownload(
        new Blob([result.value as unknown as BlobPart], { type: 'application/pdf' }),
        `${baseName(info.fileName)}-edited.pdf`,
      );
      toast.push(t('Edited PDF downloaded.', '已下载修改后的 PDF。'), 'success');
    } else {
      setFailure(result.error);
    }
    setLoading(null);
    setProgress(null);
  };

  const reset = () => {
    setInfo(null);
    setSources([]);
    setRemoved(null);
    setPages([]);
    setSelected(new Set());
    setLoading(null);
    setProgress(null);
    setError(null);
    setPending(null);
    setPasswordOpen(false);
  };

  const metadataFields = info
    ? [
        [t('Title', '标题'), info.metadata.title],
        [t('Author', '作者'), info.metadata.author],
        [t('Subject', '主题'), info.metadata.subject],
        [t('Keywords', '关键词'), info.metadata.keywords],
        [t('Creator', '创建工具'), info.metadata.creator],
        [t('Producer', '生成工具'), info.metadata.producer],
        [t('Created', '创建时间'), prettyDate(info.metadata.creationDate)],
        [t('Modified', '修改时间'), prettyDate(info.metadata.modificationDate)],
      ]
    : [];

  const progressLabel = (() => {
    if (!progress) return '';
    if (loading === 'export') {
      return t(
        `Building PDF ${progress.done}/${progress.total}`,
        `正在生成 PDF ${progress.done}/${progress.total}`,
      );
    }
    if (loading === 'images') {
      return t(
        `Reading images ${progress.done}/${progress.total}`,
        `正在读取图片 ${progress.done}/${progress.total}`,
      );
    }
    return t(
      `Rendering pages ${progress.done}/${progress.total}`,
      `正在渲染页面 ${progress.done}/${progress.total}`,
    );
  })();

  return (
    <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handlePdfFile(file);
          event.target.value = '';
        }}
      />
      <input
        ref={addPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleAddPdf(file);
          event.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif"
        multiple
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length > 0) void handleImages(files);
          event.target.value = '';
        }}
      />

      {!info ? (
        <div className="p-4 sm:p-5">
          {loading === 'read' && progress ? (
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center"
            >
              <SpinnerIcon size={22} className="text-accent" />
              <p className="text-[12px] text-muted">{progressLabel}</p>
              <p className="text-[10px] text-faint">
                {t('Pages are rendered locally.', '页面在本地渲染。')}
              </p>
            </div>
          ) : (
            <FileDropzone
              onFiles={(files) => {
                const file = files[0];
                if (file) void handlePdfFile(file);
              }}
              disabled={busy}
              multiple={false}
              accept="application/pdf,.pdf"
              showPaste={false}
              formats="PDF"
              icon={<FileTextIcon size={26} />}
              title={t('Drop a PDF here, or click to choose', '拖入 PDF，或点击选择')}
              draggingTitle={t('Drop the PDF here', '松开以读取 PDF')}
              chooseLabel={t('Choose a PDF', '选择 PDF')}
            />
          )}
          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-xl border border-danger/20 bg-danger/5 px-3 py-2 text-[11px] leading-relaxed text-danger"
            >
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-raised text-ink">
                <FileTextIcon size={17} />
              </span>
              <div className="min-w-0">
                <p
                  className="max-w-[280px] truncate text-[12.5px] font-medium text-ink sm:max-w-[420px]"
                  title={info.fileName}
                >
                  {info.fileName}
                </p>
                <p className="mt-0.5 font-mono text-[9.5px] text-faint">
                  {pages.length} {t('pages', '页')} · {formatBytes(info.fileSize)}
                </p>
              </div>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                icon={<UploadIcon size={13} />}
                onClick={() => addPdfInputRef.current?.click()}
                disabled={busy}
              >
                {t('Add PDF', '添加 PDF')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<ImagePlusIcon size={13} />}
                onClick={() => imageInputRef.current?.click()}
                disabled={busy}
              >
                {t('Add images', '添加图片')}
              </Button>
              <Button
                size="sm"
                icon={<DownloadIcon size={13} />}
                loading={loading === 'export'}
                onClick={() => void exportPdf()}
                disabled={busy && loading !== 'export'}
              >
                {t('Export PDF', '导出 PDF')}
              </Button>
              <IconButton
                label={t('Choose another PDF', '更换 PDF')}
                size="sm"
                onClick={reset}
                disabled={busy}
              >
                <CloseIcon size={14} />
              </IconButton>
            </div>
          </div>

          <div className="border-b border-line px-4 py-3 sm:px-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {metadataFields.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-faint">
                    {label}
                  </dt>
                  <dd className="mt-0.5 truncate text-[10.5px] text-ink-soft" title={value || '—'}>
                    {value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 sm:px-5">
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-[11px] text-muted">
              <input
                type="checkbox"
                checked={allSelected}
                ref={(element) => {
                  if (element) element.indeterminate = selected.size > 0 && !allSelected;
                }}
                onChange={toggleAll}
                className="size-4 accent-[var(--accent)]"
              />
              {t('Select all', '全选')}
            </label>
            <span className="font-mono text-[9.5px] text-faint">
              {selected.size} {t('selected', '已选')}
            </span>
            {selected.size === 0 ? (
              <span id={selectionHintId} className="text-[10px] text-faint">
                {t('Select pages to enable edit actions.', '选择页面后可批量编辑。')}
              </span>
            ) : null}
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                icon={<RotateCcwIcon size={13} />}
                disabled={selected.size === 0 || busy}
                aria-describedby={selected.size === 0 ? selectionHintId : undefined}
                onClick={() => rotate(-90)}
              >
                {t('Rotate left', '左转 90°')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<RotateCwIcon size={13} />}
                disabled={selected.size === 0 || busy}
                aria-describedby={selected.size === 0 ? selectionHintId : undefined}
                onClick={() => rotate(90)}
              >
                {t('Rotate right', '右转 90°')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<FlipHorizontalIcon size={13} />}
                disabled={selected.size === 0 || busy}
                aria-describedby={selected.size === 0 ? selectionHintId : undefined}
                onClick={toggleMirror}
                aria-pressed={allMirrored}
                className={cn(allMirrored && 'border-accent/50 bg-accent-soft/50')}
              >
                {t('Mirror', '镜像')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<ContrastIcon size={13} />}
                disabled={selected.size === 0 || busy}
                aria-describedby={selected.size === 0 ? selectionHintId : undefined}
                onClick={toggleBlackWhite}
                aria-pressed={allBlackWhite}
                className={cn(allBlackWhite && 'border-accent/50 bg-accent-soft/50')}
              >
                {t('B&W', '黑白')}
              </Button>
              <Button
                size="sm"
                variant="danger"
                icon={<TrashIcon size={13} />}
                disabled={selected.size === 0 || busy}
                aria-describedby={selected.size === 0 ? selectionHintId : undefined}
                onClick={deleteSelected}
              >
                {t('Delete', '删除')}
              </Button>
            </div>
          </div>

          {loading && progress ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 border-b border-line bg-sunken/30 px-4 py-2 text-[10.5px] text-muted sm:px-5"
            >
              <SpinnerIcon size={13} className="text-accent" />
              {progressLabel}
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="border-b border-danger/15 bg-danger/5 px-4 py-2.5 text-[11px] leading-relaxed text-danger sm:px-5"
            >
              {error}
            </p>
          ) : null}

          {removed && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sunken/40 px-4 py-2 text-[13px]">
              <span role="status">
                {t(
                  `Pages removed: ${removed.selected.size} · Remaining: ${pages.length}`,
                  `已移除 ${removed.selected.size} 页，剩余 ${pages.length} 页`,
                )}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setPages(removed.pages);
                  setSelected(removed.selected);
                  setRemoved(null);
                }}
              >
                {t('Undo deletion', '撤销删除')}
              </Button>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 bg-sunken/30 p-3 sm:grid-cols-3 sm:gap-5 sm:p-5 lg:grid-cols-4">
            {pages.map((page, index) => {
              const isSelected = selected.has(page.id);
              return (
                <div
                  key={page.id}
                  onClick={() => toggleSelected(page.id)}
                  className={cn(
                    'group relative cursor-pointer rounded-xl border bg-surface p-2 transition-[border-color,box-shadow,background-color] duration-200',
                    isSelected
                      ? 'border-accent/60 bg-accent-soft/20 ring-1 ring-accent/15'
                      : 'border-line hover:border-line-strong',
                  )}
                >
                  <div className="flex items-center justify-between pl-1">
                    <span className="font-mono text-[9px] tabular-nums text-faint">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <label
                      className="-mr-1 flex size-9 cursor-pointer items-center justify-center rounded-full"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        aria-label={t(`Select page ${index + 1}`, `选择第 ${index + 1} 页`)}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => toggleSelected(page.id)}
                        className="size-4 accent-[var(--accent)]"
                      />
                    </label>
                  </div>
                  <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-sunken/30 p-2">
                    <img
                      src={page.thumbnailUrl}
                      alt=""
                      draggable={false}
                      className="max-h-full max-w-full object-contain transition-transform duration-200"
                      style={{
                        transform: `rotate(${page.rotation}deg) scaleX(${page.mirrored ? -1 : 1}) scale(${page.rotation % 180 !== 0 ? 0.72 : 1})`,
                        filter: page.blackWhite ? 'grayscale(1) contrast(2.4)' : undefined,
                      }}
                    />
                  </div>
                  <div className="mt-1.5 flex min-h-[18px] flex-wrap items-center gap-1 px-0.5">
                    <span className="rounded-full border border-line bg-sunken/40 px-1.5 py-0.5 font-mono text-[8px] text-faint">
                      {page.kind === 'pdf' ? 'PDF' : t('IMG', '图片')}
                    </span>
                    {page.rotation !== 0 ? (
                      <span className="rounded-full border border-line bg-sunken/40 px-1.5 py-0.5 font-mono text-[8px] text-faint">
                        {page.rotation}°
                      </span>
                    ) : null}
                    {page.mirrored ? (
                      <span className="rounded-full border border-accent/25 bg-accent-soft/50 px-1.5 py-0.5 font-mono text-[8px] text-accent">
                        {t('MIRROR', '镜像')}
                      </span>
                    ) : null}
                    {page.blackWhite ? (
                      <span className="rounded-full border border-accent/25 bg-accent-soft/50 px-1.5 py-0.5 font-mono text-[8px] text-accent">
                        {t('B&W', '黑白')}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate px-0.5 text-[9px] text-faint" title={page.name}>
                    {page.name}
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}

      <PdfPasswordDialog
        open={passwordOpen}
        busy={passwordBusy}
        error={passwordError}
        onSubmit={(password) => void submitPassword(password)}
        onClose={closePassword}
      />
    </section>
  );
}
