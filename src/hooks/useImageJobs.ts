import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '../components/ui/Toast';
import { getCodecClient } from '../lib/conversion/client';
import { runConversionQueue, type QueueRunSummary } from '../lib/conversion/queue';
import type { ConversionStage, ConvertPayload } from '../lib/conversion/protocol';
import {
  OUTPUT_FORMAT_MAP,
  OUTPUT_FORMATS,
  detectSourceFormat,
  needsWorkerDecode,
  supportsMode,
  type Mode,
  type OutputFormat,
  type SourceFormat,
} from '../lib/formats';
import { t } from '../lib/i18n';
import { createNativePreview } from '../lib/preview';
import { baseName, createLimiter, todayStamp, triggerDownload, uid } from '../lib/utils';
import { createImagesZip } from '../lib/zip';

export type JobStatus = 'probing' | 'ready' | 'queued' | 'converting' | 'done' | 'error';

export interface JobResult {
  blob: Blob;
  url: string;
  size: number;
  format: OutputFormat;
  mode: Mode;
  quality: number;
  width: number;
  height: number;
}

export interface ImageJob {
  id: string;
  file: File;
  source: SourceFormat;
  width?: number;
  height?: number;
  thumbnail: string | null;
  thumbnailIsObjectUrl: boolean;
  status: JobStatus;
  stage?: ConversionStage;
  error?: string;
  previewFailed?: boolean;
  stale: boolean;
  result?: JobResult;
}

export interface ConversionSettings {
  format: OutputFormat;
  mode: Mode;
  quality: number;
  background: string;
  preserveMetadata: boolean;
}

export interface QueueStats {
  totalCount: number;
  totalBytes: number;
  doneCount: number;
  errorCount: number;
  doneInputBytes: number;
  doneOutputBytes: number;
  savings: number;
}

export interface ConversionRunSummary extends QueueRunSummary {
  /** Timestamp used by the UI to announce and reveal the finished run. */
  finishedAt: number;
}

const previewLimiter = createLimiter(3);

const initialQualities = Object.fromEntries(
  OUTPUT_FORMATS.map((format) => [format.id, format.defaultQuality]),
) as Record<OutputFormat, number>;

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

function messageFor(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? t('Processing failed', '处理失败'));
}

function outputName(fileName: string, format: OutputFormat): string {
  return `${baseName(fileName)}.${OUTPUT_FORMAT_MAP[format].ext}`;
}

export function useImageJobs() {
  const toast = useToast();
  const [jobs, setJobs] = useState<ImageJob[]>([]);
  const [format, setFormatState] = useState<OutputFormat>('png');
  const [mode, setModeState] = useState<Mode>('lossless');
  const [qualityByFormat, setQualityByFormat] =
    useState<Record<OutputFormat, number>>(initialQualities);
  const [background, setBackgroundState] = useState('#ffffff');
  const [preserveMetadata, setPreserveMetadataState] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [runProgress, setRunProgress] = useState({ total: 0, done: 0 });
  const [lastRun, setLastRun] = useState<ConversionRunSummary | null>(null);

  const jobsRef = useRef(jobs);
  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  const settings = useMemo<ConversionSettings>(
    () => ({
      format,
      mode,
      quality: qualityByFormat[format],
      background,
      preserveMetadata,
    }),
    [format, mode, qualityByFormat, background, preserveMetadata],
  );
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const markStale = useCallback(() => {
    setJobs((current) => {
      if (!current.some((job) => job.status === 'done' && !job.stale)) return current;
      return current.map((job) =>
        job.status === 'done' && !job.stale ? { ...job, stale: true } : job,
      );
    });
  }, []);

  const updateJob = useCallback(
    (id: string, patch: Partial<ImageJob> | ((job: ImageJob) => Partial<ImageJob>)) => {
      setJobs((current) => {
        let changed = false;
        const next = current.map((job) => {
          if (job.id !== id) return job;
          const values = typeof patch === 'function' ? patch(job) : patch;
          const merged = { ...job, ...values };
          if (job.thumbnailIsObjectUrl && job.thumbnail && merged.thumbnail !== job.thumbnail) {
            URL.revokeObjectURL(job.thumbnail);
          }
          changed = true;
          return merged;
        });
        return changed ? next : current;
      });
    },
    [],
  );

  const probe = useCallback(
    async (job: ImageJob) => {
      if (!needsWorkerDecode(job.source)) {
        const preview = await previewLimiter(() => createNativePreview(job.file));
        if (preview) {
          updateJob(job.id, (current) => ({
            width: preview.width,
            height: preview.height,
            thumbnail: preview.url,
            thumbnailIsObjectUrl: true,
            status: current.status === 'probing' ? 'ready' : current.status,
            previewFailed: false,
          }));
          return;
        }
      }

      try {
        const result = await getCodecClient().probe(job.file);
        updateJob(job.id, (current) => ({
          width: result.width,
          height: result.height,
          thumbnail: result.thumbnail ?? current.thumbnail,
          thumbnailIsObjectUrl: result.thumbnail ? false : current.thumbnailIsObjectUrl,
          status: current.status === 'probing' ? 'ready' : current.status,
          previewFailed: result.thumbnail ? false : true,
        }));
      } catch {
        updateJob(job.id, {
          status: 'ready',
          previewFailed: true,
        });
      }
    },
    [updateJob],
  );

  const addFiles = useCallback(
    (incoming: File[], options?: { allowDuplicates?: boolean }) => {
      if (incoming.length === 0) return;
      const existing = new Set(jobsRef.current.map((job) => fileKey(job.file)));
      const allowDuplicates = options?.allowDuplicates ?? false;
      const accepted: File[] = [];
      let unsupported = 0;
      let duplicates = 0;

      for (const file of incoming) {
        if (detectSourceFormat(file) === 'unknown' || file.size === 0) {
          unsupported += 1;
          continue;
        }
        const key = fileKey(file);
        if (!allowDuplicates && existing.has(key)) {
          duplicates += 1;
          continue;
        }
        existing.add(key);
        accepted.push(file);
      }

      if (unsupported > 0) {
        toast.push(
          t(
            `Ignored ${unsupported} unsupported file${unsupported === 1 ? '' : 's'}`,
            `已忽略 ${unsupported} 个不支持的文件`,
          ),
          'error',
        );
      }
      if (duplicates > 0) {
        toast.push(
          t(
            `Skipped ${duplicates} duplicate file${duplicates === 1 ? '' : 's'}`,
            `已跳过 ${duplicates} 个重复文件`,
          ),
        );
      }
      if (accepted.length === 0) return;

      const newJobs: ImageJob[] = accepted.map((file) => ({
        id: uid(),
        file,
        source: detectSourceFormat(file),
        thumbnail: null,
        thumbnailIsObjectUrl: false,
        status: 'probing',
        stale: false,
      }));

      setJobs((current) => [...current, ...newJobs]);
      newJobs.forEach((job) => {
        void probe(job);
      });
    },
    [probe, toast],
  );

  const removeJob = useCallback((id: string) => {
    setJobs((current) => {
      const job = current.find((candidate) => candidate.id === id);
      if (!job || job.status === 'converting' || job.status === 'queued') return current;
      if (job.thumbnailIsObjectUrl && job.thumbnail) URL.revokeObjectURL(job.thumbnail);
      if (job.result) URL.revokeObjectURL(job.result.url);
      return current.filter((candidate) => candidate.id !== id);
    });
  }, []);

  const clearJobs = useCallback(() => {
    if (isConverting) return;
    setJobs((current) => {
      for (const job of current) {
        if (job.thumbnailIsObjectUrl && job.thumbnail) URL.revokeObjectURL(job.thumbnail);
        if (job.result) URL.revokeObjectURL(job.result.url);
      }
      return [];
    });
    setRunProgress({ total: 0, done: 0 });
  }, [isConverting]);

  const setModeStateSafe = useCallback((nextFormat: OutputFormat) => {
    setModeState((currentMode) =>
      supportsMode(nextFormat, currentMode)
        ? currentMode
        : OUTPUT_FORMAT_MAP[nextFormat].defaultMode,
    );
  }, []);

  const setFormat = useCallback(
    (next: OutputFormat) => {
      if (next === format) return;
      markStale();
      setFormatState(next);
      setModeStateSafe(next);
    },
    [format, markStale, setModeStateSafe],
  );

  const setMode = useCallback(
    (next: Mode) => {
      if (!supportsMode(format, next) || next === mode) return;
      markStale();
      setModeState(next);
    },
    [format, mode, markStale],
  );

  const setQuality = useCallback(
    (value: number) => {
      markStale();
      setQualityByFormat((current) => ({ ...current, [format]: value }));
    },
    [format, markStale],
  );

  const setBackground = useCallback(
    (value: string) => {
      markStale();
      setBackgroundState(value);
    },
    [markStale],
  );

  const setPreserveMetadata = useCallback(
    (value: boolean) => {
      markStale();
      setPreserveMetadataState(value);
    },
    [markStale],
  );

  const runningRef = useRef(false);
  const runAbortRef = useRef<AbortController | null>(null);

  const convertAll = useCallback(async () => {
    if (runningRef.current) return;
    const targets = jobsRef.current.filter(
      (job) => job.status !== 'done' || job.stale || job.result === undefined,
    );
    if (targets.length === 0) return;

    runningRef.current = true;
    const controller = new AbortController();
    runAbortRef.current = controller;
    const activeSettings = settingsRef.current;
    const targetIds = new Set(targets.map((job) => job.id));

    setJobs((current) =>
      current.map((job) => {
        if (!targetIds.has(job.id)) return job;
        if (job.result) URL.revokeObjectURL(job.result.url);
        return {
          ...job,
          status: 'queued',
          stage: undefined,
          error: undefined,
          stale: false,
          result: undefined,
        };
      }),
    );

    setIsConverting(true);
    setRunProgress({ total: targets.length, done: 0 });

    const client = getCodecClient();
    const conversionOptions = {
      format: activeSettings.format,
      mode: activeSettings.mode,
      quality: activeSettings.quality,
      background: activeSettings.background,
      preserveMetadata: activeSettings.preserveMetadata,
    };

    let summary: QueueRunSummary = {
      total: targets.length,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };
    let runnerError: unknown = null;
    try {
      summary = await runConversionQueue<ImageJob, ConvertPayload>(
        targets,
        {
          convert: (target, signal) =>
            client.convert(
              target.file,
              conversionOptions,
              (stage) => updateJob(target.id, { stage }),
              signal,
            ),
          onStart: (target) =>
            updateJob(target.id, { status: 'converting', stage: 'decoding', error: undefined }),
          onDone: (target, result) => {
            const blob = new Blob([result.buffer], { type: result.mimeType });
            const url = URL.createObjectURL(blob);
            updateJob(target.id, (current) => ({
              status: 'done',
              stage: undefined,
              error: undefined,
              stale: false,
              width: result.width,
              height: result.height,
              thumbnail: result.thumbnail ?? current.thumbnail,
              thumbnailIsObjectUrl: result.thumbnail ? false : current.thumbnailIsObjectUrl,
              result: {
                blob,
                url,
                size: blob.size,
                format: activeSettings.format,
                mode: activeSettings.mode,
                quality: activeSettings.quality,
                width: result.width,
                height: result.height,
              },
            }));
          },
          onError: (target, error) =>
            updateJob(target.id, {
              status: 'error',
              stage: undefined,
              error: messageFor(error),
              stale: false,
            }),
          onCancelled: (target) =>
            updateJob(target.id, { status: 'ready', stage: undefined, error: undefined }),
          onProgress: (progress) => setRunProgress(progress),
        },
        { concurrency: client.concurrency, signal: controller.signal },
      );
    } catch (error) {
      runnerError = error;
    }

    // Defensive reset: no job may be left stuck in a running state after a stop.
    setJobs((current) =>
      current.some((job) => job.status === 'queued' || job.status === 'converting')
        ? current.map((job) =>
            job.status === 'queued' || job.status === 'converting'
              ? { ...job, status: 'ready', stage: undefined, error: undefined }
              : job,
          )
        : current,
    );

    const stopped = summary.cancelled > 0 || summary.completed + summary.failed < summary.total;
    if (runnerError !== null) {
      toast.push(messageFor(runnerError), 'error');
    } else if (stopped) {
      const detailsEn = [
        `${summary.completed} done`,
        ...(summary.failed > 0 ? [`${summary.failed} failed`] : []),
        ...(summary.cancelled > 0 ? [`${summary.cancelled} ready to retry`] : []),
      ].join(' · ');
      const detailsZh = [
        `已完成 ${summary.completed} 张`,
        ...(summary.failed > 0 ? [`失败 ${summary.failed} 张`] : []),
        ...(summary.cancelled > 0 ? [`${summary.cancelled} 张待重试`] : []),
      ].join(' · ');
      toast.push(t(`Conversion stopped · ${detailsEn}`, `已停止转换 · ${detailsZh}`));
    } else if (summary.failed > 0) {
      toast.push(
        t(
          `${summary.failed} image${summary.failed === 1 ? '' : 's'} failed. See the list for details.`,
          `${summary.failed} 张图片处理失败，请查看列表中的说明`,
        ),
        'error',
      );
    }

    setLastRun({ ...summary, finishedAt: Date.now() });
    runningRef.current = false;
    runAbortRef.current = null;
    setIsConverting(false);
    setRunProgress({ total: 0, done: 0 });
  }, [toast, updateJob]);

  const cancelConversion = useCallback(() => {
    if (!runningRef.current) return;
    runAbortRef.current?.abort();
    // Belt and suspenders: also cancel any conversion still queued in the
    // codec client (e.g. behind an in-flight probe) and recycle its workers.
    getCodecClient().cancelConversions();
    // Give immediate UI feedback for jobs that have not started yet; in-flight
    // jobs settle through the runner's onCancelled callback.
    setJobs((current) => {
      if (!current.some((job) => job.status === 'queued')) return current;
      return current.map((job) =>
        job.status === 'queued' ? { ...job, status: 'ready', stage: undefined } : job,
      );
    });
  }, []);

  const downloadJob = useCallback((job: ImageJob) => {
    if (!job.result) return;
    triggerDownload(job.result.blob, outputName(job.file.name, job.result.format));
  }, []);

  const downloadAll = useCallback(async () => {
    const done = jobsRef.current.filter((job) => job.result);
    if (done.length === 0) return;
    setIsZipping(true);
    try {
      const blob = await createImagesZip(
        done.map((job) => ({
          name: outputName(job.file.name, job.result!.format),
          blob: job.result!.blob,
        })),
      );
      triggerDownload(blob, `cantstop-images-${todayStamp()}.zip`);
      toast.push(
        t(
          `Packed ${done.length} image${done.length === 1 ? '' : 's'} into a ZIP`,
          `已打包 ${done.length} 张图片`,
        ),
        'success',
      );
    } catch {
      toast.push(
        t(
          'ZIP download failed. Try downloading images one by one.',
          '打包下载失败，请尝试逐张下载',
        ),
        'error',
      );
    } finally {
      setIsZipping(false);
    }
  }, [toast]);

  const downloadSources = useCallback(async () => {
    const current = jobsRef.current;
    if (current.length === 0) return;
    if (current.length === 1) {
      triggerDownload(current[0].file, current[0].file.name);
      toast.push(
        t('Source image downloaded without converting.', '已跳过转换，直接下载原图。'),
        'success',
      );
      return;
    }

    setIsZipping(true);
    try {
      const blob = await createImagesZip(
        current.map((job) => ({
          name: job.file.name,
          blob: job.file,
        })),
      );
      triggerDownload(blob, `cantstop-sources-${todayStamp()}.zip`);
      toast.push(
        t(
          `Packed ${current.length} source images into a ZIP.`,
          `已将 ${current.length} 张原图打包为 ZIP。`,
        ),
        'success',
      );
    } catch {
      toast.push(t('Could not download the source images.', '原图下载失败，请重试。'), 'error');
    } finally {
      setIsZipping(false);
    }
  }, [toast]);

  const stats = useMemo<QueueStats>(() => {
    let totalBytes = 0;
    let doneInputBytes = 0;
    let doneOutputBytes = 0;
    let doneCount = 0;
    let errorCount = 0;
    for (const job of jobs) {
      totalBytes += job.file.size;
      if (job.status === 'error') errorCount += 1;
      if (job.result) {
        doneCount += 1;
        doneInputBytes += job.file.size;
        doneOutputBytes += job.result.size;
      }
    }
    return {
      totalCount: jobs.length,
      totalBytes,
      doneCount,
      errorCount,
      doneInputBytes,
      doneOutputBytes,
      savings: doneInputBytes > 0 ? 1 - doneOutputBytes / doneInputBytes : 0,
    };
  }, [jobs]);

  const needsConvertCount = useMemo(
    () => jobs.filter((job) => job.status !== 'done' || job.stale || !job.result).length,
    [jobs],
  );

  const activeJob = useMemo(() => jobs.find((job) => job.status === 'converting'), [jobs]);

  const overallProgress = useMemo(() => {
    if (runProgress.total === 0) return 0;
    const converting = jobs.filter((job) => job.status === 'converting');
    const partial = converting.reduce(
      (sum, job) => sum + (job.stage === 'encoding' ? 0.65 : 0.2),
      0,
    );
    return Math.min(100, ((runProgress.done + partial) / runProgress.total) * 100);
  }, [jobs, runProgress]);

  useEffect(() => {
    return () => {
      if (runAbortRef.current) {
        runAbortRef.current.abort();
        getCodecClient().cancelConversions();
        runAbortRef.current = null;
        runningRef.current = false;
      }
      for (const job of jobsRef.current) {
        if (job.thumbnailIsObjectUrl && job.thumbnail) URL.revokeObjectURL(job.thumbnail);
        if (job.result) URL.revokeObjectURL(job.result.url);
      }
    };
  }, []);

  return {
    jobs,
    settings,
    format,
    mode,
    quality: qualityByFormat[format],
    background,
    preserveMetadata,
    setFormat,
    setMode,
    setQuality,
    setBackground,
    setPreserveMetadata,
    addFiles,
    removeJob,
    clearJobs,
    convertAll,
    cancelConversion,
    downloadJob,
    downloadAll,
    downloadSources,
    isConverting,
    isZipping,
    lastRun,
    activeJob,
    overallProgress,
    runProgress,
    stats,
    needsConvertCount,
  };
}
