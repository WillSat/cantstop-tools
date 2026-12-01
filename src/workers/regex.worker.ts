import {
  MATCH_LIMIT,
  type RegexMatch,
  type RegexWorkerRequest,
  type RegexWorkerResponse,
} from '../lib/regex';

interface WorkerScope {
  postMessage(message: RegexWorkerResponse): void;
  onmessage: ((event: MessageEvent<RegexWorkerRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;

function serializeMatch(match: RegExpExecArray | RegExpMatchArray): RegexMatch {
  return {
    index: match.index ?? 0,
    value: match[0],
    groups: match.slice(1).map((group) => group ?? null),
    named: match.groups
      ? Object.entries(match.groups).map(([name, value]) => ({ name, value: value ?? null }))
      : [],
  };
}

scope.onmessage = (event) => {
  const started = performance.now();
  const { id, pattern, flags, text } = event.data;

  try {
    const regex = new RegExp(pattern, flags);
    const matches: RegexMatch[] = [];
    let truncated = false;

    if (flags.includes('g')) {
      for (const match of text.matchAll(regex)) {
        if (matches.length >= MATCH_LIMIT) {
          truncated = true;
          break;
        }
        matches.push(serializeMatch(match));
      }
    } else {
      const match = regex.exec(text);
      if (match) matches.push(serializeMatch(match));
    }

    scope.postMessage({
      id,
      ok: true,
      matches,
      truncated,
      durationMs: performance.now() - started,
    });
  } catch (error) {
    scope.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : '无效的正则表达式',
      durationMs: performance.now() - started,
    });
  }
};
