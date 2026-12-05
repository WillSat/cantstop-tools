export type ReactionGrade = 'excellent' | 'pass' | 'keep';

/**
 * Reference thresholds for the average of all rounds, in milliseconds.
 * Display and input latency vary by device, so these are guidance only.
 */
export const REACTION_STANDARDS = {
  excellent: 220,
  pass: 320,
} as const;

export function reactionGrade(average: number): ReactionGrade {
  if (average <= REACTION_STANDARDS.excellent) return 'excellent';
  if (average <= REACTION_STANDARDS.pass) return 'pass';
  return 'keep';
}
