/**
 * Cross-tool cache lifecycle event contract.
 *
 * PwaProvider dispatches `cantstop:cache-cleared` on the window after it
 * clears Cache Storage, so tools that keep verified model chunks cached can
 * reset their cached UI state and dispose in-memory clients.
 */
export const AI_CACHE_CLEARED_EVENT = 'cantstop:cache-cleared';

export function subscribeToAiCacheCleared(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const listener = () => handler();
  window.addEventListener(AI_CACHE_CLEARED_EVENT, listener);
  return () => window.removeEventListener(AI_CACHE_CLEARED_EVENT, listener);
}
