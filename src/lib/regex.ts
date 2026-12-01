export const REGEX_FLAGS = [
  { flag: 'g', label: '全局', description: '查找所有匹配' },
  { flag: 'i', label: '忽略大小写', description: '不区分大小写' },
  { flag: 'm', label: '多行', description: '^ 和 $ 匹配每行' },
  { flag: 's', label: '点匹配换行', description: '. 可以匹配换行符' },
  { flag: 'u', label: 'Unicode', description: '启用 Unicode 模式' },
  { flag: 'v', label: 'Unicode 集合', description: '启用 Unicode 集合模式，与 u 互斥' },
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
      error: string;
      durationMs: number;
    };

export type RegexStatus = 'idle' | 'running' | 'done' | 'error' | 'timeout';

export interface RegexState {
  status: RegexStatus;
  matches: RegexMatch[];
  truncated: boolean;
  durationMs: number;
  error: string | null;
}

export function regexFlagsString(flags: RegexFlag[]): string {
  return REGEX_FLAGS.map((item) => item.flag)
    .filter((flag) => flags.includes(flag))
    .join('');
}
