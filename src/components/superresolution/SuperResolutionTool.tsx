import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWindowPaste } from '../../hooks/useSiteMeta';
import { t } from '../../lib/i18n';
import {
  MAX_OUTPUT_PIXELS,
  MAX_OUTPUT_SIDE,
  ONNX_RUNTIME_WEB_URL,
  REAL_ESRGAN_URL,
  SUPER_RESOLUTION_MODELS,
  SUPER_RESOLUTION_MODEL_LIST,
  outputLimitReason,
  outputSize,
  type OutputLimitReason,
  type SuperResolutionModelId,
} from '../../lib/superres/models';
import { isModelCached, loadModelBuffer } from '../../lib/superres/modelStore';
import { SuperResolutionCancelledError, SuperResolutionClient } from '../../lib/superres/client';
import { subscribeToAiCacheCleared } from '../../lib/superres/events';
import {
  baseName,
  cn,
  formatBytes,
  formatDimensions,
  formatNumber,
  triggerDownload,
} from '../../lib/utils';
import { FileDropzone } from '../common/FileDropzone';
import { AlertIcon, CloseIcon, DownloadIcon, ImageIcon, SpinnerIcon } from '../icons';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { Comparison } from './Comparison';
import { ModelPicker } from './ModelPicker';
import { ProgressPanel } from './ProgressPanel';
import type { WorkProgress } from './progress';

type Phase = 'idle' | 'probing' | 'ready' | 'working' | 'done';
type GpuState = 'checking' | 'ready' | 'unsupported';
type PreviewView = 'source' | 'result' | 'compare';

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
      `The result cannot exceed ${formatNumber(MAX_OUTPUT_PIXELS)} pixels (about 16.8 MP). Crop the image first.`,
      `结果不能超过 ${formatNumber(MAX_OUTPUT_PIXELS)} 像素（约 16.8 MP），请先裁剪图片。`,
    );
  }
  return null;
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <p
      className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-3 text-[11px] leading-relaxed text-danger"
      role="alert"
    >
      <AlertIcon size={13} className="mt-px shrink-0" />
      {message}
    </p>
  );
}

function NoticeBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div
      className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[11px] leading-relaxed text-muted"
      role="status"
    >
      <AlertIcon size={13} className="mt-0.5 shrink-0 text-warn" />
      <p className="min-w-0 flex-1">{message}</p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('Dismiss', '关闭')}
        className="-m-1.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full text-faint transition-colors hover:bg-sunken hover:text-ink"
      >
        <CloseIcon size={13} />
      </button>
    </div>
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
  const [notice, setNotice] = useState<string | null>(null);
  const [cached, setCached] = useState<Partial<Record<SuperResolutionModelId, boolean>>>({});
  const [cacheEpoch, setCacheEpoch] = useState(0);

  const clientRef = useRef<SuperResolutionClient | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const probeSeqRef = useRef(0);
  const runSeqRef = useRef(0);
  const sourceRef = useRef<SourceImage | null>(null);
  const hasResultRef = useRef(false);
  const resultElementRef = useRef<HTMLDivElement | null>(null);
  const revealResultRef = useRef(false);

  const getClient = useCallback(() => {
    if (!clientRef.current) clientRef.current = new SuperResolutionClient();
    return clientRef.current;
  }, []);

  const clearResult = useCallback(() => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
    hasResultRef.current = false;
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

  // Verify cached models on mount and whenever the PWA clears Cache Storage.
  useEffect(() => {
    let active = true;
    setCached({});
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
  }, [cacheEpoch]);

  // Clearing browser caches invalidates cached-model state and the warm client
  // (which keeps the verified model/runtime in worker memory).
  useEffect(() => {
    return subscribeToAiCacheCleared(() => {
      runSeqRef.current += 1;
      probeSeqRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      clientRef.current?.dispose();
      clientRef.current = null;
      setProgress(null);
      setError(null);
      setPhase((current) => {
        if (current !== 'working' && current !== 'probing') return current;
        if (!sourceRef.current) return 'idle';
        return hasResultRef.current ? 'done' : 'ready';
      });
      setCacheEpoch((epoch) => epoch + 1);
    });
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

  // After a run completes, move focus to the result (and scroll it into view on
  // mobile, where the progress + Start button live below the preview).
  useEffect(() => {
    if (phase !== 'done' || !result || !revealResultRef.current) return;
    revealResultRef.current = false;
    const element = resultElementRef.current;
    if (!element) return;
    const canQuery = typeof window.matchMedia === 'function';
    const isMobile = canQuery && window.matchMedia('(max-width: 1023px)').matches;
    if (isMobile && typeof element.scrollIntoView === 'function') {
      const reduced = canQuery && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }
    element.focus({ preventScroll: true });
  }, [phase, result]);

  const spec = SUPER_RESOLUTION_MODELS[modelId];
  const output = useMemo(
    () => (source ? outputSize(source.width, source.height, spec.scale) : null),
    [source, spec.scale],
  );
  const limit = output ? outputLimitReason(output) : null;
  const limitText = limitMessage(limit);
  const isWorking = phase === 'working';
  const isProbing = phase === 'probing';
  const canStart = Boolean(source) && gpu === 'ready' && !limit && !isWorking && !isProbing;

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (phase === 'working' || phase === 'probing') return;
      const file = files[0];
      if (!file) return;
      const previousPhase = phase;
      const seq = probeSeqRef.current + 1;
      probeSeqRef.current = seq;
      setError(null);
      setNotice(
        files.length > 1
          ? t(
              'Only one image can be upscaled at a time. Using the first file; the others were ignored.',
              '一次只能放大一张图片，已使用第一个文件，其余文件已忽略。',
            )
          : null,
      );
      setPhase('probing');
      try {
        const info = await getClient().probe(file);
        if (probeSeqRef.current !== seq) return;
        // Only replace the current image/result once the new probe succeeds.
        clearResult();
        const nextSource: SourceImage = {
          file,
          width: info.width,
          height: info.height,
          thumbnail: info.thumbnail,
        };
        sourceRef.current = nextSource;
        setSource(nextSource);
        setView('source');
        setPhase('ready');
      } catch (probeError) {
        if (probeSeqRef.current !== seq) return;
        // Probe failed: keep the previous image/result untouched.
        setPhase(previousPhase);
        setError(errorMessage(probeError));
      }
    },
    [clearResult, getClient, phase],
  );

  useWindowPaste((files) => {
    void handleFiles(files);
  }, gpu === 'ready');

  const selectModel = (id: SuperResolutionModelId) => {
    if (id === modelId || isWorking || isProbing) return;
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
    setPhase(source ? (hasResultRef.current ? 'done' : 'ready') : 'idle');
  }, [source]);

  const handleStart = async () => {
    if (!source || !canStart) return;
    const seq = runSeqRef.current + 1;
    runSeqRef.current = seq;
    setError(null);
    setNotice(null);
    setPhase('working');
    if (!result) setView('source');
    const controller = new AbortController();
    abortRef.current = controller;

    const client = getClient();
    const runtimeNeeded = !client.isRuntimeReady();
    const modelNeeded = !client.isModelLoaded(modelId);
    setProgress({
      runtime: runtimeNeeded
        ? { phase: 'manifest', loaded: 0, total: 0, ready: false }
        : { phase: 'ready', loaded: 1, total: 1, ready: true },
      model: modelNeeded
        ? {
            loaded: 0,
            total: spec.bytes,
            cached: cached[modelId] === true,
            partsDone: 0,
            partsTotal: spec.parts.length,
            ready: false,
          }
        : {
            loaded: spec.bytes,
            total: spec.bytes,
            cached: true,
            partsDone: spec.parts.length,
            partsTotal: spec.parts.length,
            ready: true,
          },
      stage: null,
    });

    try {
      // Prepare the self-hosted runtime and load/cache the model in parallel.
      const runtimeTask = runtimeNeeded
        ? client
            .prepareRuntime((event) => {
              if (runSeqRef.current !== seq || event.kind !== 'runtime-progress') return;
              setProgress((current) =>
                current
                  ? {
                      ...current,
                      runtime: {
                        phase: event.phase,
                        loaded: event.loaded,
                        total: event.total,
                        ready: false,
                      },
                    }
                  : current,
              );
            })
            .then(() => {
              if (runSeqRef.current !== seq) return;
              setProgress((current) => {
                if (!current) return current;
                const total = current.runtime?.total || 1;
                return {
                  ...current,
                  runtime: {
                    phase: current.runtime?.phase ?? 'import',
                    loaded: total,
                    total,
                    ready: true,
                  },
                };
              });
            })
        : Promise.resolve();

      const modelTask = modelNeeded
        ? loadModelBuffer(spec, {
            signal: controller.signal,
            onProgress: (download) => {
              if (runSeqRef.current !== seq) return;
              setProgress((current) =>
                current
                  ? {
                      ...current,
                      model: {
                        loaded: download.loaded,
                        total: download.total,
                        cached: download.cached,
                        partsDone: download.partsDone,
                        partsTotal: download.partsTotal,
                        ready: false,
                      },
                    }
                  : current,
              );
            },
          }).then((buffer) => {
            if (runSeqRef.current !== seq) return null;
            setCached((current) => ({ ...current, [modelId]: true }));
            setProgress((current) =>
              current
                ? {
                    ...current,
                    model: {
                      loaded: spec.bytes,
                      total: spec.bytes,
                      // Keep whether this run read from cache or downloaded so
                      // the "ready" row reports it accurately.
                      cached: current.model?.cached ?? false,
                      partsDone: spec.parts.length,
                      partsTotal: spec.parts.length,
                      ready: true,
                    },
                  }
                : current,
            );
            return buffer;
          })
        : Promise.resolve(null);

      const [, modelBuffer] = await Promise.all([runtimeTask, modelTask]);
      if (runSeqRef.current !== seq) return;

      setProgress((current) =>
        current ? { ...current, stage: { stage: 'initialize', done: 0, total: 0 } } : current,
      );
      if (modelBuffer) {
        await client.loadModel(modelId, modelBuffer, (event) => {
          if (runSeqRef.current !== seq) return;
          if (event.kind === 'stage') {
            setProgress((current) =>
              current
                ? {
                    ...current,
                    stage: {
                      stage: event.stage,
                      done: event.tileDone ?? 0,
                      total: event.tileTotal ?? 0,
                    },
                  }
                : current,
            );
          }
        });
        if (runSeqRef.current !== seq) return;
      }

      const outputResult = await client.upscale(source.file, modelId, (event) => {
        if (runSeqRef.current !== seq) return;
        if (event.kind === 'stage') {
          setProgress((current) =>
            current
              ? {
                  ...current,
                  stage: {
                    stage: event.stage,
                    done: event.tileDone ?? 0,
                    total: event.tileTotal ?? 0,
                  },
                }
              : current,
          );
        } else if (event.kind === 'progress') {
          setProgress((current) =>
            current
              ? {
                  ...current,
                  stage: { stage: 'process', done: event.done, total: event.total },
                }
              : current,
          );
        }
      });
      if (runSeqRef.current !== seq) return;

      const url = URL.createObjectURL(outputResult.blob);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = url;
      hasResultRef.current = true;
      revealResultRef.current = true;
      setResult({
        blob: outputResult.blob,
        url,
        width: outputResult.width,
        height: outputResult.height,
        scale: spec.scale,
      });
      setView('compare');
      setProgress(null);
      setPhase('done');
    } catch (startError) {
      if (runSeqRef.current !== seq) return;
      controller.abort();
      if (startError instanceof SuperResolutionCancelledError) {
        setProgress(null);
        setPhase(source ? (hasResultRef.current ? 'done' : 'ready') : 'idle');
        return;
      }
      setProgress(null);
      setPhase(hasResultRef.current ? 'done' : 'ready');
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

  const displayImage = result && view === 'result' ? result.url : (source?.thumbnail ?? null);
  const displayAlt =
    result && view === 'result' ? t('Upscaled result', '放大结果') : t('Source image', '原始图片');

  if (!source) {
    return (
      <div className="space-y-3">
        {gpu === 'unsupported' ? (
          <div className="grid min-h-[clamp(19rem,40svh,32rem)] place-items-center rounded-[24px] border border-line bg-surface p-5 shadow-panel sm:p-6">
            <div className="flex max-w-lg flex-col items-center gap-4 text-center">
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-warn/10 text-warn">
                <AlertIcon size={24} />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-medium text-ink">
                  {t('WebGPU is not available', '当前浏览器无法使用 WebGPU')}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {t(
                    'This tool runs the AI model locally with WebGPU. Use a recent version of Chrome or Edge and enable hardware acceleration.',
                    '这个工具需要 WebGPU 在本地运行 AI 模型。请使用最新版 Chrome / Edge，并确认已开启硬件加速。',
                  )}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-5"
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
            disabled={isProbing}
            title={t('Drop one image here, or click to choose', '拖入一张图片，或点击选择')}
            hint={t('One image per run · drag, click or paste', '每次一张图片 · 拖拽、点击或粘贴')}
            showPaste={gpu === 'ready'}
            formats="PNG · JPG · WEBP · HEIC · AVIF · JXL"
          />
        )}

        {isProbing ? (
          <p
            className="flex items-center justify-center gap-2 text-[10.5px] text-muted"
            role="status"
          >
            <SpinnerIcon size={12} />
            {t('Reading image…', '正在读取图片…')}
          </p>
        ) : null}

        {notice ? <NoticeBanner message={notice} onDismiss={() => setNotice(null)} /> : null}

        {error ? <ErrorBanner message={error} /> : null}
      </div>
    );
  }

  return (
    <div>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_344px] lg:gap-6">
        <div className="min-w-0 space-y-3">
          <FileDropzone
            compact
            onFiles={(files) => void handleFiles(files)}
            multiple={false}
            disabled={isWorking || isProbing || gpu === 'unsupported'}
            hint={t('Replace the current image', '更换当前图片')}
            formats="PNG · JPG · WEBP · HEIC · AVIF · JXL"
          />

          {isProbing ? (
            <p className="flex items-center gap-2 text-[10.5px] text-muted" role="status">
              <SpinnerIcon size={12} />
              {t('Reading new image…', '正在读取新图片…')}
            </p>
          ) : null}

          {notice ? <NoticeBanner message={notice} onDismiss={() => setNotice(null)} /> : null}

          <section
            className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel"
            aria-busy={isWorking || undefined}
          >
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
                  {(
                    [
                      ['compare', t('Compare', '对照')],
                      ['source', t('Source', '原图')],
                      ['result', t('Result', '结果')],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={view === id}
                      onClick={() => setView(id)}
                      className={cn(
                        'h-9 rounded-full px-3 text-[10.5px] transition-colors',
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
                {view === 'compare' && result ? (
                  <Comparison
                    key={result.url}
                    original={source.file}
                    resultUrl={result.url}
                    thumbnail={source.thumbnail}
                  />
                ) : displayImage ? (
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
                    <span className="text-[10.5px]">{t('Preview unavailable', '无法预览')}</span>
                  </div>
                )}
              </div>

              {phase === 'done' && result ? (
                <div
                  ref={resultElementRef}
                  tabIndex={-1}
                  role="status"
                  aria-live="polite"
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border-t border-line pt-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                >
                  <p className="text-[10.5px] text-muted">
                    <span className="font-medium text-ink">
                      {t('Upscaling complete', '放大完成')}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {formatDimensions(result.width, result.height)}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{formatBytes(result.blob.size)}</span>
                    <span aria-hidden="true"> · </span>
                    PNG
                  </p>
                  <Button
                    variant="primary"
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

          {error ? <ErrorBanner message={error} /> : null}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <section className="rounded-[24px] border border-line bg-surface p-4 shadow-panel sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[13px] font-medium text-ink">
                {t('Upscale settings', '放大设置')}
              </h2>
              <span className="font-mono text-[9px] text-faint">{spec.scale}×</span>
            </div>

            <ModelPicker
              modelId={modelId}
              onSelect={selectModel}
              disabled={isWorking || isProbing || gpu === 'unsupported'}
              cached={cached}
            />

            <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-[10.5px]">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-faint">{t('Output size', '输出尺寸')}</dt>
                <dd className="font-mono tabular-nums text-ink">
                  {output ? formatDimensions(output.width, output.height) : '—'}
                </dd>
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
              variant={phase === 'done' ? 'secondary' : 'primary'}
              onClick={() => void handleStart()}
              disabled={!canStart}
              loading={isWorking}
            >
              {isWorking
                ? t('Working…', '处理中…')
                : phase === 'done'
                  ? t('Run again', '重新放大')
                  : t('Start upscaling', '开始放大')}
            </Button>

            {isWorking && progress ? (
              <ProgressPanel className="mt-3" progress={progress} onCancel={cancel} />
            ) : null}

            <p className="mt-3 text-[9.5px] leading-relaxed text-faint">
              {t('Images are processed locally and never uploaded.', '图片在本地处理，不会上传。')}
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
