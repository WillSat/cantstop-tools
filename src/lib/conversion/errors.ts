import { t } from '../i18n';

/**
 * Rejection reason for conversions cancelled by the user (Stop button or an
 * AbortSignal). Callers must treat it as "not started / reset to ready", never
 * as a failure.
 */
export class ConversionCancelledError extends Error {
  readonly cancelled = true;

  constructor(message?: string) {
    super(message ?? t('Conversion stopped', '已停止转换'));
    this.name = 'ConversionCancelledError';
  }
}

export function isConversionCancelled(error: unknown): error is ConversionCancelledError {
  if (error instanceof ConversionCancelledError) return true;
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'ConversionCancelledError'
  );
}
