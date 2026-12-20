import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { ToolPage, Choices, panel } from '../components/common/ToolPage';
import { FileDropzone } from '../components/common/FileDropzone';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/ProgressBar';
import { useToast } from '../components/ui/Toast';
import { useWindowPaste } from '../hooks/useSiteMeta';
import { decodeImageFile } from '../lib/image/decode';
import { region, renderMasks, type Mask, type Point, type Region } from '../lib/image/privacy';
import { encodeCanvas } from '../lib/canvasExport';
import { t } from '../lib/i18n';
import { clamp, formatBytes, formatDimensions, triggerDownload } from '../lib/utils';

export default function PrivacyPage() {
  const [source, setSource] = useState<ImageData | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mask['mode']>('cover');
  const [size, setSize] = useState(20);
  const [color, setColor] = useState('#171717');
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [masks, setMasks] = useState<Mask[]>([]);
  const [count, setCount] = useState(0);
  const [draft, setDraft] = useState<Region | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState(false);
  const [failed, setFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<Point | null>(null);
  const start = useRef<{ id: number; at: Point } | null>(null);
  const toast = useToast();
  async function load(files: File[]) {
    if (!files.length || busy) return;
    setBusy(true);
    try {
      const image = await decodeImageFile(files[0]);
      setSource(image);
      setMasks([]);
      setCount(0);
      setZoom(1);
      setPan(false);
      setSize(clamp(Math.round(Math.max(image.width, image.height) / 70), 8, 120));
    } catch {
      toast.push(
        t(
          'Unable to open this image. Try a smaller PNG or JPEG.',
          '无法打开图片，请尝试较小的 PNG 或 JPG。',
        ),
        'error',
      );
    } finally {
      setBusy(false);
    }
  }
  useWindowPaste(load, !source && !busy);
  useLayoutEffect(() => {
    if (!source || !canvas.current) return;
    try {
      renderMasks(canvas.current, source, masks.slice(0, count));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [source, masks, count]);
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - box.left) / box.width, 0, 1) * e.currentTarget.width,
      y: clamp((e.clientY - box.top) / box.height, 0, 1) * e.currentTarget.height,
    };
  }
  function cancel() {
    start.current = null;
    setDraft(null);
  }
  async function save() {
    if (!canvas.current || failed || draft) return;
    setBusy(true);
    try {
      let output = canvas.current;
      if (format === 'jpg') {
        const flat = document.createElement('canvas');
        flat.width = output.width;
        flat.height = output.height;
        const ctx = flat.getContext('2d')!;
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, flat.width, flat.height);
        ctx.drawImage(output, 0, 0);
        output = flat;
      }
      const blob = await encodeCanvas(output, format === 'png' ? 'image/png' : 'image/jpeg');
      triggerDownload(blob, 'private.' + format);
      toast.push(
        t('Downloaded', '已下载') +
          ' · ' +
          formatDimensions(output.width, output.height) +
          ' · ' +
          formatBytes(blob.size),
        'success',
      );
    } catch {
      toast.push(t('Export failed. Try a smaller image.', '导出失败，请尝试较小的图片。'), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <ToolPage
      guide={t(
        'Drag to mark areas. Choose a style before each new selection. Zoom in for details and switch to pan to scroll. Export without selections to remove metadata alone. Only the decoded frame is exported. JPEG fills transparent areas with white.',
        '在图片上拖动框选，每次框选前选择样式。放大后可切到移动模式滚动查看。不框选直接导出即可单独移除元数据。仅导出解码后的单帧，JPG 的透明区域用白色填充。',
      )}
    >
      {!source ? (
        <FileDropzone
          multiple={false}
          disabled={busy}
          onFiles={load}
          hint={t(
            'Cover, pixelate or blur private details. Export without the original EXIF or GPS data.',
            '支持遮挡、马赛克和模糊，导出自动移除原图 EXIF 和定位信息。',
          )}
        />
      ) : (
        <div className={panel + ' grid gap-4'}>
          <div className="flex flex-wrap items-center gap-3">
            <Choices
              name={t('Effect', '处理方式')}
              value={mode}
              onChange={(v) => {
                setMode(v);
                setPan(false);
              }}
              items={[
                ['cover', t('Cover', '遮挡')],
                ['mosaic', t('Pixelate', '马赛克')],
                ['blur', t('Blur', '模糊')],
              ]}
            />
            {mode === 'cover' ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  className="size-10 cursor-pointer rounded-lg border border-line p-1"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
                {t('Fill color', '遮挡颜色')}
              </label>
            ) : (
              <label className="flex flex-wrap items-center gap-2 text-sm">
                {t('Strength', '强度')}
                <input
                  type="range"
                  min={4}
                  max={160}
                  value={size}
                  onChange={(e) => setSize(+e.target.value)}
                />
                {size} px
              </label>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="sm:ml-auto"
              disabled={busy}
              onClick={() => {
                cancel();
                setSource(null);
              }}
            >
              {t('Change image', '更换图片')}
            </Button>
          </div>
          <p className="text-sm text-muted">
            {t(
              'Drag to mark an area. Use opaque covers for sensitive details. Blur and pixelation can leave information readable.',
              '拖动框选区域。敏感信息请用不透明遮挡，模糊和马赛克仍可能保留可辨认的细节。',
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!count}
              onClick={() => setCount(count - 1)}
            >
              {t('Undo', '撤销')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={count >= masks.length}
              onClick={() => setCount(count + 1)}
            >
              {t('Redo', '重做')}
            </Button>
            <Button variant="ghost" size="sm" disabled={!count} onClick={() => setCount(0)}>
              {t('Reset', '重置')}
            </Button>
            <div className="flex items-center gap-2 sm:ml-auto">
              <select
                aria-label={t('Zoom', '缩放')}
                className="h-9 rounded-xl border border-line bg-paper px-2 text-sm"
                value={zoom}
                onChange={(e) => {
                  setZoom(+e.target.value);
                  setPan(false);
                }}
              >
                {[1, 2, 4].map((v) => (
                  <option key={v} value={v}>
                    {v === 1 ? t('Fit', '适应窗口') : v + '×'}
                  </option>
                ))}
              </select>
              {zoom > 1 && (
                <Button
                  variant={pan ? 'primary' : 'secondary'}
                  aria-pressed={pan}
                  size="sm"
                  onClick={() => setPan(!pan)}
                >
                  {t('Pan', '移动')}
                </Button>
              )}
            </div>
          </div>
          <div ref={viewport} className="max-h-[62vh] min-w-0 overflow-auto rounded-xl bg-sunken">
            <div
              className="relative mx-auto"
              style={{
                width: zoom * 100 + '%',
                maxWidth: (62 * zoom * source.width) / source.height + 'vh',
              }}
            >
              <canvas
                ref={canvas}
                width={source.width}
                height={source.height}
                aria-label={t('Image editor', '图片编辑区')}
                className="block h-auto w-full select-none"
                style={{
                  touchAction: 'none',
                  cursor: pan ? 'move' : 'crosshair',
                  background: format === 'jpg' ? 'white' : undefined,
                }}
                onPointerDown={(e) => {
                  if (busy || e.button !== 0 || !e.isPrimary || start.current) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  if (pan && viewport.current) {
                    drag.current = {
                      x: e.clientX + viewport.current.scrollLeft,
                      y: e.clientY + viewport.current.scrollTop,
                    };
                    return;
                  }
                  start.current = { id: e.pointerId, at: point(e) };
                }}
                onPointerMove={(e) => {
                  if (drag.current && viewport.current && e.isPrimary) {
                    viewport.current.scrollTo(
                      drag.current.x - e.clientX,
                      drag.current.y - e.clientY,
                    );
                  }
                  if (start.current?.id === e.pointerId)
                    setDraft(region(start.current.at, point(e)));
                }}
                onLostPointerCapture={(e) => {
                  drag.current = null;
                  if (start.current?.id === e.pointerId) cancel();
                }}
                onPointerUp={(e) => {
                  if (start.current?.id !== e.pointerId) return;
                  const end = point(e),
                    at = start.current.at;
                  const rect = region(at, end);
                  cancel();
                  if (at.x === end.x || at.y === end.y) return;
                  setMasks([...masks.slice(0, count), { ...rect, mode, size, color }]);
                  setCount(count + 1);
                }}
              />
              {draft && (
                <div
                  className="pointer-events-none absolute border border-dashed border-white outline outline-black"
                  style={{
                    background: mode === 'cover' ? color : '#80808088',
                    left: (draft.x / source.width) * 100 + '%',
                    top: (draft.y / source.height) * 100 + '%',
                    width: (draft.width / source.width) * 100 + '%',
                    height: (draft.height / source.height) * 100 + '%',
                  }}
                />
              )}
            </div>
          </div>
          {failed && (
            <p role="alert" className="text-danger">
              {t(
                'Cannot render all areas. Undo or choose a smaller image.',
                '无法绘制全部区域，请撤销或选择较小的图片。',
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <p aria-live="polite" className="mr-auto text-sm text-muted">
              {formatDimensions(source.width, source.height)} · {t(count + ' areas', count + ' 处')}
              <br />
              {t('Original metadata removed on export', '导出时移除原图元数据')}
            </p>
            <Choices
              name={t('File format', '导出格式')}
              value={format}
              onChange={setFormat}
              items={[
                ['png', 'PNG'],
                ['jpg', 'JPG'],
              ]}
            />
            <Button loading={busy} disabled={!!draft || failed} onClick={save}>
              {count
                ? t('Export image', '导出图片')
                : t('Remove metadata & export', '清除元数据并导出')}
            </Button>
          </div>
        </div>
      )}
      {busy && (
        <ProgressBar className="mt-3" indeterminate label={t('Processing image', '正在处理图片')} />
      )}
    </ToolPage>
  );
}
