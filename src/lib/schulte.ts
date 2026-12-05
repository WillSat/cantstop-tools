import type { SchulteSize } from '../hooks/useSchulteTable';

export type SchulteGrade = 'excellent' | 'pass' | 'keep';

export interface SchulteStandard {
  /** Milliseconds. */
  pass: number;
  /** Milliseconds. */
  excellent: number;
}

/**
 * Reference times for a clean run (no mistakes, mouse or touch, quiet room).
 * They are guidance, not a medical or psychological assessment.
 */
export const SCHULTE_STANDARDS: Record<SchulteSize, SchulteStandard> = {
  3: { pass: 12_000, excellent: 7_000 },
  4: { pass: 22_000, excellent: 13_000 },
  5: { pass: 35_000, excellent: 20_000 },
  6: { pass: 52_000, excellent: 32_000 },
};

export function schulteGrade(size: SchulteSize, time: number): SchulteGrade {
  const standard = SCHULTE_STANDARDS[size];
  if (time <= standard.excellent) return 'excellent';
  if (time <= standard.pass) return 'pass';
  return 'keep';
}

export function formatStandard(milliseconds: number): string {
  return `${Math.round(milliseconds / 1000)}s`;
}
