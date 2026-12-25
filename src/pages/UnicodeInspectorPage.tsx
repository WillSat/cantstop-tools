import { useMemo, useState } from 'react';
import { ToolPage, CopyResult, field, panel } from '../components/common/ToolPage';
import { Button } from '../components/ui/Button';
import { t } from '../lib/i18n';
import { inspect, invisible } from '../lib/unicodeInspector';

const pageSize = 50;
export function UnicodeInspectorPage() {
  const [text, setText] = useState('');
  const [only, setOnly] = useState(false);
  const [page, setPage] = useState(0);
  const { chars, hidden, bytes } = useMemo(() => {
    const chars = Array.from(text);
    const hidden: number[] = [];
    chars.forEach((char, i) => {
      if (invisible(char)) hidden.push(i);
    });
    return { chars, hidden, bytes: new TextEncoder().encode(text).length };
  }, [text]);
  const total = only ? hidden.length : chars.length;
  const rows = Array.from({ length: Math.min(pageSize, total - page * pageSize) }, (_, i) => {
    const pos = page * pageSize + i;
    const index = only ? hidden[pos] : pos;
    const char = chars[index];
    return { index, char, ...inspect(char) };
  });
  function update(value: string) {
    setText(value);
    setPage(0);
  }
  return (
    <ToolPage
      guide={t(
        'Positions count code points from 1. Spaces, controls and invisible formatting marks are flagged. A single emoji can contain several code points. UTF-8 shows bytes and UTF-16 shows code units in hexadecimal. Text fields normalize line endings to LF.',
        '从 1 开始按码点标记位置。空格、控制符和隐藏格式标记都会被标出。一个表情可能包含多个码点。UTF-8 显示十六进制字节，UTF-16 显示十六进制编码单元。文本框会将换行统一为 LF。',
      )}
    >
      <div className="tool-split items-start">
        <section className={panel + ' min-[60rem]:sticky min-[60rem]:top-24'}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="inspect" className="text-sm font-medium">
              {t('Text', '待检查文本')}
            </label>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  update('A\u200b中\u00a0👩‍💻\nB');
                  setOnly(false);
                }}
              >
                {t('Try example', '载入示例')}
              </Button>
              <Button variant="ghost" size="sm" disabled={!text} onClick={() => update('')}>
                {t('Clear', '清空')}
              </Button>
            </div>
          </div>
          <textarea
            id="inspect"
            className={field + ' font-mono min-[60rem]:min-h-52'}
            rows={4}
            spellCheck={false}
            value={text}
            onChange={(e) => update(e.target.value)}
            placeholder={t(
              'Type or paste text to inspect each code point',
              '输入或粘贴文本，逐个查看码点与编码',
            )}
          />
          <div
            aria-live="polite"
            className="mt-4 grid grid-cols-2 gap-4 rounded-2xl bg-sunken/60 p-4 sm:grid-cols-4 min-[60rem]:grid-cols-2"
          >
            {[
              [t('Code points', '码点'), chars.length],
              [t('Invisible', '不可见字符'), hidden.length],
              [t('UTF-8 bytes', 'UTF-8 字节'), bytes],
              [t('UTF-16 units', 'UTF-16 单元'), text.length],
            ].map(([key, value]) => (
              <div key={key}>
                <p className="text-xs text-muted">{key}</p>
                <p className="text-xl font-medium tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        </section>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={only}
                onChange={(e) => {
                  setOnly(e.target.checked);
                  setPage(0);
                }}
              />
              {t('Invisible only', '仅看不可见字符')}
            </label>
            <CopyResult
              caption={total > pageSize ? t('Copy page', '复制本页') : undefined}
              text={rows
                .map((r) => [r.index + 1, r.point, r.kind, r.utf8, r.utf16].join('\t'))
                .join('\n')}
            />
          </div>
          <div className="mt-3 divide-y divide-line border-y border-line">
            {rows.map((r) => (
              <div
                key={r.index}
                className="grid grid-cols-[2rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-3 sm:grid-cols-[3rem_2fr_1fr_1fr]"
              >
                <span className="text-xs text-muted tabular-nums">{r.index + 1}</span>
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunken text-lg">
                    {invisible(r.char) ? '·' : <bdi>{r.char}</bdi>}
                  </span>
                  <div>
                    <p className="font-mono text-sm">{r.point}</p>
                    <p
                      className={
                        'text-xs ' + (invisible(r.char) ? 'font-medium text-accent' : 'text-muted')
                      }
                    >
                      {r.kind}
                    </p>
                  </div>
                </div>
                {['UTF-8', 'UTF-16'].map((encoding, i) => (
                  <div className="col-start-2 font-mono text-xs sm:col-auto" key={encoding}>
                    <span className="mr-2 text-faint sm:block">{encoding}</span>
                    {i ? r.utf16 : r.utf8}
                  </div>
                ))}
              </div>
            ))}
            {!total && (
              <p className="py-10 text-center text-sm text-muted min-[60rem]:py-36">
                {text
                  ? t('No invisible characters found.', '未检测到不可见字符。')
                  : t('Code points and encodings will appear here.', '在这里查看码点和编码。')}
              </p>
            )}
          </div>
          {total > pageSize && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <Button
                size="sm"
                variant="secondary"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                {t('Previous', '上一页')}
              </Button>
              {page + 1} / {Math.ceil(total / pageSize)}
              <Button
                size="sm"
                variant="secondary"
                disabled={(page + 1) * pageSize >= total}
                onClick={() => setPage(page + 1)}
              >
                {t('Next', '下一页')}
              </Button>
            </div>
          )}
        </section>
      </div>
    </ToolPage>
  );
}
