export const REGEX_FLAGS = [
  {
    flag: 'g',
    label: '全局',
    labelEn: 'Global',
    description: '查找所有匹配',
    descriptionEn: 'Find all matches',
  },
  {
    flag: 'i',
    label: '忽略大小写',
    labelEn: 'Ignore case',
    description: '不区分大小写',
    descriptionEn: 'Case-insensitive matching',
  },
  {
    flag: 'm',
    label: '多行',
    labelEn: 'Multiline',
    description: '^ 和 $ 匹配每行',
    descriptionEn: '^ and $ match each line',
  },
  {
    flag: 's',
    label: '点匹配换行',
    labelEn: 'Dot all',
    description: '. 可以匹配换行符',
    descriptionEn: '. also matches newlines',
  },
  {
    flag: 'u',
    label: 'Unicode',
    labelEn: 'Unicode',
    description: '启用 Unicode 模式',
    descriptionEn: 'Enable Unicode mode',
  },
  {
    flag: 'v',
    label: 'Unicode 集合',
    labelEn: 'Unicode sets',
    description: '启用 Unicode 集合模式，与 u 互斥',
    descriptionEn: 'Unicode sets mode; mutually exclusive with u',
  },
] as const;

export type RegexFlag = (typeof REGEX_FLAGS)[number]['flag'];

export const MATCH_LIMIT = 500;
export const WORKER_TIMEOUT_MS = 1500;

export interface RegexNamedGroup {
  name: string;
  value: string | null;
}

export interface RegexMatch {
  index: number;
  value: string;
  groups: Array<string | null>;
  named: RegexNamedGroup[];
}

/**
 * Stable error codes returned from the regex worker. The worker cannot see the
 * page's selected language, so it sends codes and the main thread translates.
 */
export type RegexErrorCode = 'invalid-pattern' | 'worker-unavailable' | 'worker-failed';

export interface RegexWorkerFailure {
  code: RegexErrorCode;
  /** Native RegExp message; the engine's own wording may stay as-is. */
  detail: string | null;
}

export interface RegexWorkerRequest {
  id: number;
  pattern: string;
  flags: string;
  text: string;
}

export type RegexWorkerResponse =
  | {
      id: number;
      ok: true;
      matches: RegexMatch[];
      truncated: boolean;
      durationMs: number;
    }
  | {
      id: number;
      ok: false;
      error: RegexWorkerFailure;
      durationMs: number;
    };

export type RegexStatus = 'idle' | 'running' | 'done' | 'error' | 'timeout';

export interface RegexState {
  status: RegexStatus;
  matches: RegexMatch[];
  truncated: boolean;
  durationMs: number;
  error: RegexWorkerFailure | null;
}

export function regexFlagsString(flags: RegexFlag[]): string {
  return REGEX_FLAGS.map((item) => item.flag)
    .filter((flag) => flags.includes(flag))
    .join('');
}
