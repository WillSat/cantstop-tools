import type { RuntimePhase } from '../../lib/superres/protocol';

export interface RuntimeProgressView {
  phase: RuntimePhase;
  loaded: number;
  total: number;
  ready: boolean;
}

export interface ModelProgressView {
  loaded: number;
  total: number;
  cached: boolean;
  partsDone: number;
  partsTotal: number;
  ready: boolean;
}

export type StageView = 'initialize' | 'process' | 'encode';

export interface StageProgressView {
  stage: StageView;
  done: number;
  total: number;
}

/**
 * The runtime and model are prepared in parallel, so the progress panel keeps
 * two independent bars until both are ready, then shows the inference stage.
 */
export interface WorkProgress {
  runtime: RuntimeProgressView | null;
  model: ModelProgressView | null;
  stage: StageProgressView | null;
}

export function runtimePercent(progress: RuntimeProgressView): number | null {
  if (progress.ready) return 100;
  if (progress.phase === 'assets' && progress.total > 0) {
    return Math.min(100, (progress.loaded / progress.total) * 100);
  }
  return null;
}

export function modelPercent(progress: ModelProgressView): number | null {
  if (progress.ready) return 100;
  if (progress.total > 0) {
    return Math.min(100, (progress.loaded / progress.total) * 100);
  }
  if (progress.partsTotal > 0 && progress.partsDone > 0) {
    return Math.min(100, (progress.partsDone / progress.partsTotal) * 100);
  }
  return null;
}

export function stagePercent(progress: StageProgressView): number | null {
  if (progress.stage === 'process' && progress.total > 0) {
    return Math.min(100, (progress.done / progress.total) * 100);
  }
  return null;
}
