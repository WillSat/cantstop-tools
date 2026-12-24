import { useRef, useState } from 'react';
import Papa from 'papaparse';
import { validateRows, readCells } from '../../lib/chart';
import { t } from '../../lib/i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { PlusIcon, TrashIcon } from '../icons';

export function ChartTable({
  input,
  close,
  apply,
}: {
  input: string;
  close: () => void;
  apply: (text: string) => void;
}) {
  const [rows, edit] = useState(() =>
    input.trim()
      ? readCells(input).data
      : [
          ['X', 'Y'],
          ['1', ''],
        ],
  );
  const [error, report] = useState('');
  const cols = rows[0].length;
  const table = useRef<HTMLTableElement>(null);
  const result = validateRows(rows);
  const problem = 'problem' in result ? result : null;
  const initial = useRef<HTMLInputElement>(null);
  function focusCell(i: number, j: number) {
    const cell = table.current?.rows[i]?.cells[j + 1]?.querySelector('input');
    cell?.focus();
    cell?.select();
  }
  function paste(e: React.ClipboardEvent<HTMLInputElement>, i: number, j: number) {
    const text = e.clipboardData.getData('text/plain').replace(/\r?\n$/, '');
    if (!/[\t\r\n]/.test(text)) return;
    e.preventDefault();
    if (text.length > 500000) {
      report(t('Paste up to 500,000 characters.', '请将粘贴内容控制在 50 万字符以内。'));
      return;
    }
    const block = Papa.parse<string[]>(text, { delimiter: '\t' });
    const width = block.data[0]?.length;
    if (block.errors.length || !width || block.data.some((row) => row.length !== width)) {
      report(t('Paste a rectangular range of spreadsheet cells.', '请粘贴行列完整的表格区域。'));
      return;
    }
    if (i + block.data.length > 501 || j + width > 9) {
      report(
        t(
          'The pasted range exceeds 500 rows or 8 numeric columns.',
          '粘贴后超过 500 行或 8 列数值。',
        ),
      );
      return;
    }
    const updated = Array.from({ length: Math.max(rows.length, i + block.data.length) }, (_, r) =>
      Array.from(
        { length: Math.max(cols, j + width) },
        (_, c) => block.data[r - i]?.[c - j] ?? rows[r]?.[c] ?? '',
      ),
    );
    edit(updated);
    report('');
  }
  function save() {
    if (problem) {
      focusCell(problem.row, Math.max(0, problem.column));
      return;
    }
    const text = Papa.unparse(rows, { delimiter: '\t', newline: '\n' });
    if (text.length > 500000) {
      report(t('Use up to 500,000 characters.', '请将输入控制在 50 万字符以内。'));
      return;
    }
    apply(text);
  }
  return (
    <Dialog
      open
      initialFocusRef={initial}
      onClose={close}
      labelledBy="chart-table-title"
      className="flex max-h-[90dvh] max-w-4xl flex-col gap-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="chart-table-title" className="mr-auto text-lg font-semibold">
          {t('Edit table', '编辑表格')}
        </h2>
        <Button
          size="sm"
          variant="secondary"
          icon={<PlusIcon size={15} />}
          disabled={rows.length > 500}
          onClick={() => {
            edit([...rows, [String(rows.length), ...Array(cols - 1).fill('')]]);
            report('');
            requestAnimationFrame(() => focusCell(rows.length, 1));
          }}
        >
          {t('Row', '行')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<PlusIcon size={15} />}
          disabled={cols >= 9}
          onClick={() => {
            edit(rows.map((r, i) => [...r, i ? '' : 'Y' + cols]));
            report('');
            requestAnimationFrame(() => focusCell(0, cols));
          }}
        >
          {t('Column', '列')}
        </Button>
      </div>
      <p className="text-[13px] leading-relaxed text-muted">
        {t(
          'Paste a range starting at the selected cell. Enter moves down. Use ↑ and ↓ to move between rows.',
          '选中起始单元格后可粘贴多行多列。按 Enter 向下，按 ↑ ↓ 切换行。',
        )}
      </p>
      <div className="overflow-auto rounded-xl border border-line">
        <table ref={table} className="w-full border-collapse text-sm">
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                className={i ? 'even:bg-paper' : 'sticky top-0 z-10 bg-sunken font-semibold'}
              >
                <th className="px-2 font-mono text-xs text-muted">{i + 1}</th>
                {row.map((value, j) => (
                  <td className="min-w-28 border-l border-b border-line p-0" key={j}>
                    <div className="flex items-center">
                      {!i && (
                        <span className="pl-2 font-mono text-xs text-muted" aria-hidden="true">
                          {String.fromCharCode(65 + j)}
                        </span>
                      )}
                      <input
                        className="h-10 w-full min-w-0 scroll-mt-12 px-2 aria-invalid:bg-danger/10 focus:bg-accent-soft focus-visible:-outline-offset-2"
                        ref={
                          i === (problem?.row ?? 1) && j === (problem?.column ?? 1)
                            ? initial
                            : undefined
                        }
                        aria-invalid={problem?.row === i && problem.column === j}
                        onPaste={(e) => paste(e, i, j)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return;
                          if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            focusCell(
                              i +
                                (e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey) ? -1 : 1),
                              j,
                            );
                          }
                        }}
                        value={value}
                        aria-label={String.fromCharCode(65 + j) + (i + 1)}
                        onChange={(e) => {
                          const updated = rows.slice();
                          updated[i] = [...row];
                          updated[i][j] = e.target.value;
                          edit(updated);
                          report('');
                        }}
                      />
                      {!i && j > 0 && cols > 2 && (
                        <button
                          className="grid size-9 shrink-0 place-items-center text-muted hover:text-danger"
                          aria-label={t('Delete column ', '删除列 ') + String.fromCharCode(65 + j)}
                          onClick={() => {
                            edit(rows.map((r) => r.filter((_, k) => k !== j)));
                            report('');
                          }}
                        >
                          <TrashIcon size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                ))}
                <td>
                  {i > 0 && rows.length > 2 && (
                    <button
                      className="grid size-9 place-items-center text-muted hover:text-danger"
                      aria-label={t('Delete row ', '删除行 ') + (i + 1)}
                      onClick={() => {
                        edit(rows.filter((_, k) => k !== i));
                        report('');
                      }}
                    >
                      <TrashIcon size={15} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(error || problem) && (
        <p className="text-sm text-danger" role="alert">
          {error || problem?.problem}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={close}>
          {t('Cancel', '取消')}
        </Button>
        <Button onClick={save}>{t('Apply data', '应用数据')}</Button>
      </div>
    </Dialog>
  );
}
