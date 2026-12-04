import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * Reaction-time test state machine.
 *
 * Timing notes:
 * - The signal is painted inside a `requestAnimationFrame` callback and the
 *   React update is flushed synchronously, so the recorded start time is as
 *   close as possible to the frame the user actually sees.
 * - Responses are measured with the input event's own high-resolution
 *   timestamp instead of the time the handler happens to run.
 */

export type ReactionPhase = 'idle' | 'waiting' | 'signal' | 'early' | 'result' | 'summary';

export interface ReactionStats {
  fastest: number;
  slowest: number;
  average: number;
}

export const DEFAULT_ROUNDS = 5;
export const ROUND_OPTIONS = [3, 5, 10] as const;

/** Random delay before the signal appears, in milliseconds. */
const MIN_DELAY = 1000;
const MAX_DELAY = 3000;

/** How long a round result stays on screen before the next round starts. */
const RESULT_PAUSE = 1100;

/** How long the false-start notice stays before the round restarts. */
const EARLY_PAUSE = 1500;

/** Inputs older than this are treated as untrusted and re-timed. */
const MAX_EVENT_AGE = 250;

export function useReactionTest() {
  const [phase, setPhase] = useState<ReactionPhase>('idle');
  const [round, setRound] = useState(1);
  const [totalRounds, setTotalRoundsState] = useState<number>(DEFAULT_ROUNDS);
  const [times, setTimes] = useState<number[]>([]);
  const [lastTime, setLastTime] = useState<number | null>(null);

  const phaseRef = useRef<ReactionPhase>('idle');
  const roundRef = useRef(1);
  const totalRef = useRef<number>(DEFAULT_ROUNDS);
  const timesRef = useRef<number[]>([]);
  const signalAtRef = useRef(0);
  const shownAtRef = useRef(0);
  const frameRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const pausedRef = useRef(false);

  const cancelFrame = useCallback(() => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
  }, []);

  const cancelTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    cancelFrame();
    cancelTimer();
  }, [cancelFrame, cancelTimer]);

  const beginRound = useCallback(
    (roundNumber: number) => {
      clearTimers();
      roundRef.current = roundNumber;
      setRound(roundNumber);
      phaseRef.current = 'waiting';
      setPhase('waiting');

      signalAtRef.current =
        performance.now() + MIN_DELAY + Math.random() * (MAX_DELAY - MIN_DELAY);

      const tick = () => {
        frameRef.current = 0;
        if (phaseRef.current !== 'waiting') return;
        if (performance.now() < signalAtRef.current) {
          frameRef.current = requestAnimationFrame(tick);
          return;
        }
        // Flush synchronously so the bright state is committed to the DOM in
        // this same frame, then stamp the time right after the commit.
        flushSync(() => {
          phaseRef.current = 'signal';
          setPhase('signal');
        });
        shownAtRef.current = performance.now();
      };

      frameRef.current = requestAnimationFrame(tick);
    },
    [clearTimers],
  );

  /**
   * Register a click or key press. `eventTimeStamp` is the input event's own
   * `timeStamp` (same clock as `performance.now()`).
   */
  const respond = useCallback(
    (eventTimeStamp: number) => {
      const current = phaseRef.current;

      if (current === 'waiting') {
        // False start: the round does not count and is replayed.
        clearTimers();
        phaseRef.current = 'early';
        setPhase('early');
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          beginRound(roundRef.current);
        }, EARLY_PAUSE);
        return;
      }

      if (current !== 'signal') return;

      const now = performance.now();
      const usable =
        eventTimeStamp > 0 &&
        eventTimeStamp <= now &&
        now - eventTimeStamp < MAX_EVENT_AGE;
      const elapsed = Math.max(0, Math.round((usable ? eventTimeStamp : now) - shownAtRef.current));

      clearTimers();
      const nextTimes = [...timesRef.current, elapsed];
      timesRef.current = nextTimes;
      setTimes(nextTimes);
      setLastTime(elapsed);
      phaseRef.current = 'result';
      setPhase('result');

      const isLastRound = nextTimes.length >= totalRef.current;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        if (isLastRound) {
          phaseRef.current = 'summary';
          setPhase('summary');
        } else {
          beginRound(roundRef.current + 1);
        }
      }, RESULT_PAUSE);
    },
    [beginRound, clearTimers],
  );

  const start = useCallback(() => {
    timesRef.current = [];
    setTimes([]);
    setLastTime(null);
    pausedRef.current = false;
    beginRound(1);
  }, [beginRound]);

  const reset = useCallback(() => {
    clearTimers();
    pausedRef.current = false;
    phaseRef.current = 'idle';
    setPhase('idle');
    timesRef.current = [];
    setTimes([]);
    setLastTime(null);
    roundRef.current = 1;
    setRound(1);
  }, [clearTimers]);

  const setTotalRounds = useCallback((value: number) => {
    if (phaseRef.current !== 'idle' && phaseRef.current !== 'summary') return;
    totalRef.current = value;
    setTotalRoundsState(value);
  }, []);

  // A hidden tab pauses animation frames, so a pending signal would appear
  // unseen. Replay the current round once the tab is visible again.
  useEffect(() => {
    const onVisibilityChange = () => {
      const current = phaseRef.current;
      if (document.hidden) {
        if (current === 'waiting' || current === 'signal') {
          cancelFrame();
          pausedRef.current = true;
          if (current === 'signal') {
            phaseRef.current = 'waiting';
            setPhase('waiting');
          }
        }
        return;
      }
      if (pausedRef.current) {
        pausedRef.current = false;
        if (phaseRef.current === 'waiting') beginRound(roundRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [beginRound, cancelFrame]);

  useEffect(() => clearTimers, [clearTimers]);

  const stats = useMemo<ReactionStats | null>(() => {
    if (times.length === 0) return null;
    const total = times.reduce((sum, value) => sum + value, 0);
    return {
      fastest: Math.min(...times),
      slowest: Math.max(...times),
      average: Math.round(total / times.length),
    };
  }, [times]);

  return {
    phase,
    round,
    totalRounds,
    times,
    lastTime,
    stats,
    start,
    reset,
    respond,
    setTotalRounds,
  };
}
