// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { AI_CACHE_CLEARED_EVENT, subscribeToAiCacheCleared } from './events';

describe('AI cache-cleared event contract', () => {
  it('matches the event name dispatched by PwaProvider', () => {
    expect(AI_CACHE_CLEARED_EVENT).toBe('cantstop:cache-cleared');
  });

  it('subscribes and unsubscribes from the window event', () => {
    const handler = vi.fn();
    const unsubscribe = subscribeToAiCacheCleared(handler);

    window.dispatchEvent(new CustomEvent(AI_CACHE_CLEARED_EVENT));
    expect(handler).toHaveBeenCalledTimes(1);

    window.dispatchEvent(
      new CustomEvent(AI_CACHE_CLEARED_EVENT, { detail: { ok: true, rebuilt: true } }),
    );
    expect(handler).toHaveBeenCalledTimes(2);

    unsubscribe();
    window.dispatchEvent(new CustomEvent(AI_CACHE_CLEARED_EVENT));
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
