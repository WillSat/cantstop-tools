import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Schulte table state machine.
 *
 * The timer starts on the first correct tap (number 1) and stops when the last
 * number is found. Times use `performance.now()`; the visible clock is updated
 * from a low-frequency interval, so the displayed value never drives precision.
 */

export type SchultePhase = 'idle' | 'playing' | 'done';

export const SCHULTE_SIZES = [3, 4, 5, 6] as const;

export type SchulteSize = (typeof SCHULTE_SIZES)[number];

export const DEFAULT_SCHULTE_SIZE: SchulteSize = 5;

export interface SchulteResult {
  time: number;
  mistakes: number;
  size: SchulteSize;
}

/**
 * Only used to clear a record written by an earlier build. Scores are never
 * stored, so there is nothing to read or persist.
 */
const LEGACY_BEST_KEY = 'cantstop-schulte-best';

function shuffledNumbers(size: number): number[] {
  const numbers = Array.from({ length: size * size }, (_, index) => index + 1);
  for (let index = numbers.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [numbers[index], numbers[swap]] = [numbers[swap], numbers[index]];
  }
  return numbers;
}

export function useSchulteTable() {
  const [size, setSize] = useState<SchulteSize>(DEFAULT_SCHULTE_SIZE);
  const [phase, setPhase] = useState<SchultePhase>('idle');
  const [numbers, setNumbers] = useState<number[]>([]);
  const [next, setNext] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [result, setResult] = useState<SchulteResult | null>(null);
  const [wrongTile, setWrongTile] = useState<number | null>(null);

  const phaseRef = useRef<SchultePhase>('idle');
  const nextRef = useRef(1);
  const mistakesRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const clockRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);

  const stopClock = useCallback(() => {
    if (clockRef.current !== null) {
      window.clearInterval(clockRef.current);
      clockRef.current = null;
    }
  }, []);

  const clearWrongFlash = useCallback(() => {
    if (wrongTimerRef.current !== null) {
      window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
  }, []);

  const flashWrong = useCallback(
    (value: number) => {
      clearWrongFlash();
      setWrongTile(value);
      wrongTimerRef.current = window.setTimeout(() => {
        wrongTimerRef.current = null;
        setWrongTile(null);
      }, 420);
    },
    [clearWrongFlash],
  );

  const finish = useCallback(
    (time: number, totalMistakes: number, currentSize: SchulteSize) => {
      stopClock();
      startedAtRef.current = null;
      phaseRef.current = 'done';

      setElapsed(time);
      setResult({ time, mistakes: totalMistakes, size: currentSize });
      setPhase('done');
    },
    [stopClock],
  );

  const start = useCallback(() => {
    stopClock();
    clearWrongFlash();
    startedAtRef.current = null;
    phaseRef.current = 'playing';
    nextRef.current = 1;
    mistakesRef.current = 0;
    setNumbers(shuffledNumbers(size));
    setNext(1);
    setElapsed(0);
    setMistakes(0);
    setResult(null);
    setWrongTile(null);
    setPhase('playing');
  }, [clearWrongFlash, size, stopClock]);

  const pick = useCallback(
    (value: number) => {
      if (phaseRef.current !== 'playing') return;

      if (value !== nextRef.current) {
        mistakesRef.current += 1;
        setMistakes(mistakesRef.current);
        flashWrong(value);
        return;
      }

      const total = size * size;

      if (value === 1) {
        startedAtRef.current = performance.now();
        stopClock();
        clockRef.current = window.setInterval(() => {
          if (startedAtRef.current !== null) {
            setElapsed(performance.now() - startedAtRef.current);
          }
        }, 50);
      }

      if (value === total) {
        const startedAt = startedAtRef.current;
        finish(startedAt === null ? 0 : performance.now() - startedAt, mistakesRef.current, size);
        return;
      }

      nextRef.current = value + 1;
      setNext(value + 1);
    },
    [finish, flashWrong, size, stopClock],
  );

  const selectSize = useCallback(
    (value: SchulteSize) => {
      if (phaseRef.current === 'playing') return;
      stopClock();
      clearWrongFlash();
      phaseRef.current = 'idle';
      nextRef.current = 1;
      mistakesRef.current = 0;
      setSize(value);
      setPhase('idle');
      setNumbers([]);
      setNext(1);
      setElapsed(0);
      setMistakes(0);
      setResult(null);
      setWrongTile(null);
    },
    [clearWrongFlash, stopClock],
  );

  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_BEST_KEY);
    } catch {
      // Storage can be unavailable; there is nothing to clean up then.
    }
  }, []);

  useEffect(
    () => () => {
      stopClock();
      clearWrongFlash();
    },
    [clearWrongFlash, stopClock],
  );

  return {
    size,
    phase,
    numbers,
    next,
    elapsed,
    mistakes,
    result,
    wrongTile,
    start,
    pick,
    selectSize,
  };
}
