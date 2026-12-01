import { useMemo, useState } from 'react';
import { t } from '../lib/i18n';
import {
  formatDateTime,
  formatInputForMode,
  formatUtcOffset,
  getLocalTimeZone,
  parseTimeInput,
  type TimeFormatResult,
  type TimeInputMode,
} from '../lib/time/timestamp';

interface ParsedState {
  result: TimeFormatResult | null;
  error: string | null;
}

export function useTimestamp() {
  const [mode, setModeState] = useState<TimeInputMode>('timestamp');
  const [value, setValue] = useState(() => String(Math.floor(Date.now() / 1000)));

  const parsed = useMemo<ParsedState>(() => {
    if (!value.trim()) return { result: null, error: null };
    try {
      return { result: formatDateTime(parseTimeInput(value, mode)), error: null };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error ? error.message : t('Invalid time format.', '时间格式不正确。'),
      };
    }
  }, [mode, value]);

  const setMode = (next: TimeInputMode) => {
    if (next === mode) return;
    let nextValue = '';
    if (value.trim()) {
      try {
        nextValue = formatInputForMode(parseTimeInput(value, mode), next);
      } catch {
        nextValue = '';
      }
    }
    setModeState(next);
    setValue(nextValue);
  };

  const useNow = () => {
    const now = new Date();
    setValue(formatInputForMode(now, mode));
  };

  const clear = () => setValue('');

  const zone = parsed.result?.localZone ?? getLocalTimeZone();
  const offset = parsed.result?.offset ?? formatUtcOffset(new Date());

  return {
    mode,
    value,
    result: parsed.result,
    error: parsed.error,
    zone,
    offset,
    setMode,
    setValue,
    useNow,
    clear,
  };
}
