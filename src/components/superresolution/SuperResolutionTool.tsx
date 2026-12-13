import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { t } from '../../lib/i18n';
import {
  MAX_OUTPUT_MEGAPIXELS,
  MAX_OUTPUT_SIDE,
  ONNX_RUNTIME_WEB_URL,
  REAL_ESRGAN_URL,
  SUPER_RESOLUTION_MODELS,
  SUPER_RESOLUTION_MODEL_LIST,
  outputLimitReason,
  outputSize,
  type OutputLimitReason,
  type SuperResolutionModel,
  type SuperResolutionModelId,
} from '../../lib/superres/models';
import { isModelCached, loadModelBuffer } from '../../lib/superres/modelStore';
import {
  SuperResolutionCancelledError,
  SuperResolutionClient,
} from '../../lib/superres/client';
import { baseName, cn, formatBytes, formatDimensions, triggerDownload } from '../../lib/utils';
import { FileDropzone } from '../common/FileDropzone';
import { AlertIcon, DownloadIcon, ImageIcon, SpinnerIcon } from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { useToast } from '../ui/Toast';

type Phase = 'idle' | 'probing' | 'ready' | 'working' | 'done';
type GpuState = 'checking' | 'ready' | 'unsupported';
type PreviewView = 'source' | 'result';

interface SourceImage {
  file: File;
  width: number;
  height: number;
  thumbnail: string | null;
}

interface ResultImage {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  scale: number;
}

interface WorkProgress {
  stage: 'model' | 'initialize' | 'process' | 'encode';
  loaded?: number;
  total?: number;
  cached?: boolean;
  done?: number;
  tiles?: number;
}

function progressPercent(progress: WorkProgress): number | null {
  if (progress.stage === 'model' && progress.total) {
    return Math.min(100, ((progress.loaded ?? 0) / progress.total) * 100);
  }
  if (progress.stage === 'process' && progress.tiles) {
    return Math.min(100, ((progress.done ?? 0) / progress.tiles) * 100);
  }
  return null;
}

function stageLabel(progress: WorkProgress): string {
  if (progress.stage === 'model') {
    return progress.cached
      ? t('Reading cached model', '读取缓存模型')
      : t('Downloading model', '下载模型');
  }
  if (progress.stage === 'initialize') return t('Starting inference', '初始化推理');
  if (progress.stage === 'process') return t('Upscaling tiles', '逐块放大');
  return t('Encoding PNG', '编码 PNG');
}

function stageDetail(progress: WorkProgress): string {
  if (progress.stage === 'model') {
    if (progress.cached) return t('Loaded from browser cache', '已从浏览器缓存读取');
    return `${formatBytes(progress.loaded ?? 0)} / ${formatBytes(progress.total ?? 0)}`;
  }
  if (progress.stage === 'initialize') {
    return t('WebGPU · first run can take a moment', 'WebGPU · 首次初始化稍慢');
  }
  if (progress.stage === 'process') {
    return t(
      `${progress.done ?? 0} / ${progress.tiles ?? 0} tiles`,
      `${progress.done ?? 0} / ${progress.tiles ?? 0} 块`,
    );
  }
  return t('Generating a lossless PNG', '正在生成无损 PNG');
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return t('Processing failed. Please try again.', '处理失败，请重试。');
}

function limitMessage(reason: OutputLimitReason): string | null {
  if (reason === 'side') {
    return t(
      `The result cannot exceed ${MAX_OUTPUT_SIDE} px on either side. Crop the image first.`,
      `结果单边不能超过 ${MAX_OUTPUT_SIDE} px，请先裁剪图片。`,
    );
  }
  if (reason === 'pixels') {
    return t(
      `The result cannot exceed ${MAX_OUTPUT_MEGAPIXELS} MP. Crop the image first.`,
      `结果不能超过 ${MAX_OUTPUT_MEGAPIXELS * 100} 万像素，请先裁剪图片。`,
    );
  }
  return null;
}

function ModelOption({
  model,
  selected,
  disabled,
  onSelect,
}: {
  model: SuperResolutionModel;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'flex flex-col rounded-xl border px-3 py-2.5 text-left transition-colors duration-200',
        selected
          ? 'border-ink bg-ink text-paper'
          : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken/40',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium">{t(...model.label)}</span>
        <span
          className={cn(
            'font-mono text-[8px]',
            selected ? 'text-paper/55' : 'text-faint',
          )}
        >
          FP16
        </span>
      </span>
      <span
        className={cn(
          'mt-1 text-[9.5px] leading-snug',
          selected ? 'text-paper/60' : 'text-faint',
        )}
      >
        {t(...model.detail)}
      </span>
      <span
        className={cn(
          'mt-1 font-mono text-[8.5px]',
          selected ? 'text-paper/55' : 'text-faint',
        )}
      >
        {formatBytes(model.bytes)}
      </span>
    </button>
  );
}

export function SuperResolutionTool() {
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>('idle');
  const [gpu, setGpu] = useState<GpuState>('checking');
  const [modelId, setModelId] = useState<SuperResolutionModelId>('photo');
  const [source, setSource] = useState<SourceImage | null>(null);
  const [result, setResult] = useState<ResultImage | null>(null);
  const [view, setView] = useState<PreviewView>('result');
  const [progress, setProgress] = useState<WorkProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cached, setCached] = useState<Partial<Record<SuperResolutionModelId, boolean>>>({});

  const clientRef = useRef<SuperResolutionClient | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const probeSeqRef = useRef(0);
  const runSeqRef = useRef(0);

  const getClient = useCallback(() => {
    if (!clientRef.current) clientRef.current = new SuperResolutionClient();
    return clientRef.current;
  }, []);

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    setResult(null);
    setView('source');
  }, []);

  const checkGpu = useCallback(async () => {
    setGpu('checking');
    if (!('gpu' in navigator) || !navigator.gpu) {
      setGpu('unsupported');
      return;
    }
    try {
      const adapter = await navigator.gpu.requestAdapter();
      setGpu(adapter ? 'ready' : 'unsupported');
    } catch {
      setGpu('unsupported');
    }
  }, []);

  useEffect(() => {
    void checkGpu();
  }, [checkGpu]);

  useEffect(() => {
    let active = true;
    void Promise.all(
      SUPER_RESOLUTION_MODEL_LIST.map(async (model) => {
        return [model.id, await isModelCached(model)] as const;
      }),
    ).then((entries) => {
      if (!active) return;
      setCached(Object.fromEntries(entries) as Partial<Record<SuperResolutionModelId, boolean>>);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      runSeqRef.current += 1;
      probeSeqRef.current += 1;
      abortRef.current?.abort();
      clientRef.current?.dispose();
      clientRef.current = null;
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    };
  }, []);

  const spec = SUPER_RESOLUTION_MODELS[modelId];
  const output = useMemo(
    () => (source ? outputSize(source.width, source.height, spec.scale) : null),
    [source, spec.scale],
  );
  const limit = output ? outputLimitReason(output) : null;
  const limitText = limitMessage(limit);
  const isWorking = phase === 'working';
  const canStart =
    Boolean(source) &&
    gpu === 'ready' &&
    !limit &&
    phase !== 'working' &&
    phase !== 'probing';
  const percent = progress ? progressPercent(progress) : null;

  const handleFiles = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file || phase === 'working') return;
      const seq = probeSeqRef.current + 1;
      probeSeqRef.current = seq;
      clearResult();
      setSource(null);
      setError(null);
      setProgress(null);
      setPhase('probing');
      try {
        const info = await getClient().probe(file);
        if (probeSeqRef.current !== seq) return;
        setSource({
          file,
          width: info.width,
          height: info.height,
          thumbnail: info.thumbnail,
        });
        setPhase('ready');
      } catch (probeError) {
        if (probeSeqRef.current !== seq) return;
        setError(errorMessage(probeError));
        setPhase('idle');
      }
    },
    [clearResult, getClient, phase],
  );

  useWindowPaste((files) => {
    void handleFiles(files);
  });

  const selectModel = (id: SuperResolutionModelId) => {
    if (id === modelId || isWorking) return;
    setModelId(id);
    setError(null);
    if (result) {
      clearResult();
      setPhase('ready');
    }
  };

  const cancel = useCallback(() => {
    runSeqRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    clientRef.current?.cancel();
    setProgress(null);
    setPhase(source ? 'ready' : 'idle');
  }, [source]);

  const handleStart = async () => {
    if (!source || !canStart) return;
    const seq = runSeqRef.current + 1;
    runSeqRef.current = seq;
    setError(null);
    clearResult();
    setPhase('working');
    setView('source');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const client = getClient();
      if (!client.isModelLoaded(modelId)) {
        setProgress({ stage: 'model', loaded: 0, total: spec.bytes });
        const buffer = await loadModelBuffer(spec, {
          signal: controller.signal,
          onProgress: (download) => {
            if (runSeqRef.current !== seq) return;
            setProgress({
              stage: 'model',
              loaded: download.loaded,
              total: download.total,
              cached: download.cached,
            });
          },
        });
        if (runSeqRef.current !== seq) return;
        setProgress({ stage: 'initialize' });
        await client.loadModel(modelId, buffer, (event) => {
          if (runSeqRef.current !== seq) return;
          if (event.kind === 'stage') setProgress({ stage: 'initialize' });
        });
        if (runSeqRef.current !== seq) return;
        setCached((current) => ({ ...current, [modelId]: true }));
      }

      const output = await client.upscale(source.file, modelId, (event) => {
        if (runSeqRef.current !== seq) return;
        if (event.kind === 'stage') {
          setProgress({
            stage: event.stage,
            done: event.tileDone,
            tiles: event.tileTotal,
          });
          return;
        }
        setProgress({
          stage: 'process',
          done: event.done,
          tiles: event.total,
        });
      });
      if (runSeqRef.current !== seq) return;
      const url = URL.createObjectURL(output.blob);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = url;
      setResult({
        blob: output.blob,
        url,
        width: output.width,
        height: output.height,
        scale: spec.scale,
      });
      setView('result');
      setProgress(null);
      setPhase('done');
    } catch (startError) {
      if (startError instanceof SuperResolutionCancelledError) {
        if (runSeqRef.current === seq) {
          setProgress(null);
          setPhase('ready');
        }
        return;
      }
      if (runSeqRef.current !== seq) return;
      setProgress(null);
      setPhase('ready');
      setError(errorMessage(startError));
    } finally {
      if (runSeqRef.current === seq) abortRef.current = null;
    }
  };

  const handleDownload = () => {
    if (!result || !source) return;
    const filename = `${baseName(source.file.name)}-${result.scale}x.png`;
    triggerDownload(result.blob, filename);
    toast.push(t(`Downloaded ${filename}`, `已下载 ${filename}`), 'success');
  };

  const displayImage = result && view === 'result' ? result.url : source?.thumbnail ?? null;
  const displayAlt =
    result && view === 'result'
      ? t('Upscaled result', '放大结果')
      : t('Source image', '原始图片');

  if (!source) {
    return (
      <div className="mx-auto mt-7 max-w-[960px] space-y-3">
        {gpu === 'unsupported' ? (
          <div className="rounded-[24px] border border-line bg-surface p-5 shadow-panel sm:p-6">
            <div className="flex items-start gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warn/10 text-warn">
                <AlertIcon size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-ink">
                  {t('WebGPU is not available', '当前浏览器无法使用 WebGPU')}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">
                  {t(
                    'This tool runs the AI model locally with WebGPU. Use a recent version of Chrome or Edge and enable hardware acceleration.',
                    '这个工具需要 WebGPU 在本地运行 AI 模型。请使用最新版 Chrome / Edge，并确认已开启硬件加速。',
                  )}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() => void checkGpu()}
                >
                  {t('Check again', '重新检测')}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <FileDropzone
            onFiles={(files) => void handleFiles(files)}
            multiple={false}
            disabled={phase === 'probing'}
            hint={t('One image · drag, click or paste', '单张图片 · 拖拽、点击或粘贴')}
            formats="PNG · JPG · WEBP · HEIC · AVIF · JXL"
          />
        )}

        {phase === 'probing' ? (
          <p className="flex items-center justify-center gap-2 text-[10.5px] text-muted" role="status">
            <SpinnerIcon size={12} />
            {t('Reading image…', '正在读取图片…')}
          </p>
        ) : null}

        {error ? (
          <p
            className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-3 text-[11px] leading-relaxed text-danger"
            role="alert"
          >
            <AlertIcon size={13} className="mt-px shrink-0" />
            {error}
          </p>
        ) : null}

        {gpu !== 'unsupported' ? (
          <p className="text-center text-[10px] leading-relaxed text-faint">
            {t(
              'Photo 2× and anime 4×. Models download on first use and are cached in this browser. Images never leave your device.',
              '照片 2×、动漫 4×。模型首次使用时下载并缓存在浏览器中，图片不会离开本机。',
            )}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto mt-7 max-w-[1120px]">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_344px] lg:gap-6">
        <div className="min-w-0 space-y-3">
          <FileDropzone
            compact
            onFiles={(files) => void handleFiles(files)}
            multiple={false}
            disabled={isWorking}
            hint={t('Replace the current image', '更换当前图片')}
            formats="PNG · JPG · WEBP · HEIC · AVIF · JXL"
          />

          <section className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-ink" title={source.file.name}>
                  {source.file.name}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-faint">
                  <span className="tabular-nums">
                    {formatDimensions(source.width, source.height)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatBytes(source.file.size)}</span>
                </p>
              </div>

              {result ? (
                <div
                  role="group"
                  aria-label={t('Preview', '预览')}
                  className="flex items-center gap-0.5 rounded-full border border-line bg-surface/70 p-0.5"
                >
                  {([
                    ['source', t('Source', '原图')],
                    ['result', t('Result', '结果')],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={view === id}
                      onClick={() => setView(id)}
                      className={cn(
                        'h-7 rounded-full px-2.5 text-[10px] transition-colors',
                        view === id ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="p-3 sm:p-4">
              <div className="checkerboard flex min-h-[260px] items-center justify-center overflow-hidden rounded-xl border border-line p-2">
                {displayImage ? (
                  <img
                    src={displayImage}
                    alt={displayAlt}
                    className={cn(
                      'max-h-[520px] max-w-full object-contain transition-opacity duration-300',
                      isWorking && 'opacity-55',
                    )}
                    decoding="async"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-faint">
                    <ImageIcon size={24} />
                    <span className="text-[10.5px]">
                      {t('Preview unavailable', '无法预览')}
                    </span>
                  </div>
                )}
              </div>

              {isWorking && progress ? (
                <div
                  className="mt-3 rounded-xl border border-line bg-sunken/30 px-3.5 py-3"
                  aria-live="polite"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
                      <SpinnerIcon size={12} className="text-muted" />
                      {stageLabel(progress)}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-muted">
                      {percent === null ? '—' : `${Math.round(percent)}%`}
                    </span>
                  </div>
                  <ProgressBar
                    className="mt-2"
                    value={percent ?? 0}
                    indeterminate={percent === null}
                    label={t('Upscaling progress', '放大进度')}
                  />
                  <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-faint">
                    <span className="tabular-nums">{stageDetail(progress)}</span>
                    <button
                      type="button"
                      onClick={cancel}
                      className="shrink-0 underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
                    >
                      {t('Cancel', '取消')}
                    </button>
                  </div>
                </div>
              ) : null}

              {phase === 'done' && result ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  <p className="text-[10.5px] text-muted">
                    <span className="tabular-nums">
                      {formatDimensions(result.width, result.height)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{formatBytes(result.blob.size)}</span>
                    <span aria-hidden="true"> · </span>
                    PNG
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<DownloadIcon size={13} />}
                    onClick={handleDownload}
                  >
                    {t('Download PNG', '下载 PNG')}
                  </Button>
                </div>
              ) : null}
            </div>
          </section>

          {error ? (
            <p
              className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-3 text-[11px] leading-relaxed text-danger"
              role="alert"
            >
              <AlertIcon size={13} className="mt-px shrink-0" />
              {error}
            </p>
          ) : null}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <section className="rounded-[24px] border border-line bg-surface p-4 shadow-panel sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[13px] font-medium text-ink">
                {t('Upscale settings', '放大设置')}
              </h2>
              <span className="font-mono text-[9px] text-faint">{spec.scale}×</span>
            </div>

            <div className="mt-4">
              <p className="text-[11px] font-medium text-ink">{t('Model', '模型')}</p>
              <div className="mt-2 grid gap-2">
                {SUPER_RESOLUTION_MODEL_LIST.map((model) => (
                  <ModelOption
                    key={model.id}
                    model={model}
                    selected={model.id === modelId}
                    disabled={isWorking}
                    onSelect={() => selectModel(model.id)}
                  />
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-faint">
                {cached[modelId] === true
                  ? t('Model cached on this device.', '模型已缓存在本机。')
                  : cached[modelId] === false
                    ? t(
                        `First use downloads ${formatBytes(spec.bytes)}.`,
                        `首次使用需下载 ${formatBytes(spec.bytes)}。`,
                      )
                    : t('Checking model cache…', '正在检查模型缓存…')}
              </p>

            </div>

            <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-[10.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">{t('Output size', '输出尺寸')}</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {output ? formatDimensions(output.width, output.height) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">{t('Model file', '模型文件')}</dt>
                <dd className="font-mono tabular-nums text-ink">{formatBytes(spec.bytes)}</dd>
              </div>
            </dl>

            {limitText ? (
              <p className="mt-3 flex items-start gap-2 text-[10.5px] leading-relaxed text-warn">
                <AlertIcon size={12} className="mt-px shrink-0" />
                {limitText}
              </p>
            ) : null}

            {gpu === 'unsupported' ? (
              <p className="mt-3 flex items-start gap-2 text-[10.5px] leading-relaxed text-warn">
                <AlertIcon size={12} className="mt-px shrink-0" />
                {t(
                  'WebGPU is unavailable. Enable hardware acceleration or use a recent Chrome / Edge.',
                  'WebGPU 不可用。请开启硬件加速，或使用较新的 Chrome / Edge。',
                )}
              </p>
            ) : null}

            <Button
              className="mt-4 w-full"
              onClick={() => void handleStart()}
              disabled={!canStart}
            >
              {phase === 'done'
                ? t('Run again', '重新放大')
                : isWorking
                  ? t('Working…', '处理中…')
                  : t('Start upscaling', '开始放大')}
            </Button>

            <p className="mt-3 text-[9.5px] leading-relaxed text-faint">
              {t(
                'Images are processed locally and never uploaded.',
                '图片在本地处理，不会上传。',
              )}
            </p>
            <p className="mt-2 text-[9.5px] leading-relaxed text-faint">
              <a
                href={REAL_ESRGAN_URL}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
              >
                Real-ESRGAN
              </a>
              {' · BSD-3-Clause · '}
              <a
                href={ONNX_RUNTIME_WEB_URL}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
              >
                ONNX Runtime Web
              </a>
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
