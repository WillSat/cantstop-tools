import { t } from '../../lib/i18n';
import { cn, formatBytes } from '../../lib/utils';
import { CheckIcon, SpinnerIcon } from '../icons';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import {
  modelPercent,
  runtimePercent,
  stagePercent,
  type ModelProgressView,
  type RuntimeProgressView,
  type StageProgressView,
  type WorkProgress,
} from './progress';

function runtimeCopy(progress: RuntimeProgressView): { label: string; detail: string } {
  if (progress.ready) {
    return {
      label: t('AI runtime ready', 'AI 推理引擎已就绪'),
      detail: t('Self-hosted ONNX Runtime Web · verified', '本站自托管 ONNX Runtime Web · 已校验'),
    };
  }
  if (progress.phase === 'manifest') {
    return {
      label: t('Loading AI runtime', '加载 AI 推理引擎'),
      detail: t('Reading runtime manifest', '读取运行时清单'),
    };
  }
  if (progress.phase === 'verify') {
    return {
      label: t('Verifying AI runtime', '校验 AI 推理引擎'),
      detail: t('Checking SHA-256 digests', '校验 SHA-256 摘要'),
    };
  }
  if (progress.phase === 'import') {
    return {
      label: t('Starting AI runtime', '启动 AI 推理引擎'),
      detail: t('Preparing WebGPU', '准备 WebGPU'),
    };
  }
  return {
    label: t('Loading AI runtime', '加载 AI 推理引擎'),
    detail: `${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}`,
  };
}

function modelCopy(progress: ModelProgressView): { label: string; detail: string } {
  if (progress.ready) {
    return {
      label: t('Model ready', '模型已就绪'),
      detail: progress.cached
        ? t('Read from browser cache', '已从浏览器缓存读取')
        : t('Downloaded and verified', '已下载并校验'),
    };
  }
  const position =
    progress.partsTotal > 1 && !progress.ready
      ? ` · ${Math.min(progress.partsDone + 1, progress.partsTotal)}/${progress.partsTotal}`
      : '';
  return {
    label: progress.cached
      ? t('Reading cached model', '读取缓存模型')
      : t('Downloading model', '下载模型'),
    detail: `${formatBytes(progress.loaded)} / ${formatBytes(progress.total)}${position}`,
  };
}

function stageCopy(progress: StageProgressView): { label: string; detail: string } {
  if (progress.stage === 'initialize') {
    return {
      label: t('Starting inference', '初始化推理'),
      detail: t('WebGPU · first run can take a moment', 'WebGPU · 首次初始化稍慢'),
    };
  }
  if (progress.stage === 'encode') {
    return {
      label: t('Encoding PNG', '编码 PNG'),
      detail: t('Generating a lossless PNG', '正在生成无损 PNG'),
    };
  }
  return {
    label: t('Upscaling tiles', '逐块放大'),
    detail: t(
      `${progress.done} / ${progress.total} tiles`,
      `${progress.done} / ${progress.total} 块`,
    ),
  };
}

function ProgressRow({
  label,
  detail,
  percent,
  done,
}: {
  label: string;
  detail: string;
  percent: number | null;
  done: boolean;
}) {
  return (
    <div className="mt-2.5 first:mt-0">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-ink">
          {done ? (
            <CheckIcon size={12} className="shrink-0 text-accent" aria-hidden="true" />
          ) : (
            <SpinnerIcon size={12} className="shrink-0 text-muted" aria-hidden="true" />
          )}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted">
          {percent === null ? '—' : `${Math.round(percent)}%`}
        </span>
      </div>
      <ProgressBar
        className="mt-1.5"
        value={percent ?? 0}
        indeterminate={percent === null}
        label={label}
      />
      <p className="mt-1 font-mono text-[9.5px] tabular-nums text-faint">{detail}</p>
    </div>
  );
}

interface ProgressPanelProps {
  progress: WorkProgress;
  onCancel: () => void;
  className?: string;
}

/**
 * Progress panel rendered next to the primary button so mobile users can see
 * progress and cancel without scrolling back up to the preview.
 */
export function ProgressPanel({ progress, onCancel, className }: ProgressPanelProps) {
  const runtime = progress.runtime;
  const model = progress.model;
  const stage = progress.stage;
  if (!runtime && !model && !stage) return null;

  return (
    <div className={cn('rounded-xl border border-line bg-sunken/30 px-3.5 py-3', className)}>
      <div aria-live="polite" aria-atomic="false">
        {runtime ? (
          <ProgressRow
            {...runtimeCopy(runtime)}
            percent={runtimePercent(runtime)}
            done={runtime.ready}
          />
        ) : null}
        {model ? (
          <ProgressRow {...modelCopy(model)} percent={modelPercent(model)} done={model.ready} />
        ) : null}
        {stage ? (
          <ProgressRow {...stageCopy(stage)} percent={stagePercent(stage)} done={false} />
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-2.5">
        <span className="text-[10px] leading-relaxed text-faint">
          {t('You can cancel; the image stays on this device.', '可随时取消；图片始终留在本机。')}
        </span>
        <Button variant="secondary" size="sm" className="shrink-0" onClick={onCancel}>
          {t('Cancel', '取消')}
        </Button>
      </div>
    </div>
  );
}
