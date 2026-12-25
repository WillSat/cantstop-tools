import { useId } from 'react';
import { cn } from '../../lib/utils';
import { t } from '../../lib/i18n';

interface FancyTextInputProps {
  text: string;
  className?: string;
  onChange: (value: string) => void;
  onClear: () => void;
  onSample: () => void;
}

function characterCountLabel(text: string): string {
  const count = [...text].length.toLocaleString();
  return count === '1' ? t('1 character', '1 字符') : t(`${count} characters`, `${count} 字符`);
}

export function FancyTextInput({
  text,
  className,
  onChange,
  onClear,
  onSample,
}: FancyTextInputProps) {
  const inputId = useId();
  const hintId = useId();

  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-[24px] border border-line bg-surface shadow-panel',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-[13px] font-medium text-ink">{t('Your text', '输入文本')}</h2>
          <span className="font-mono text-[10.5px] tabular-nums text-faint">
            {characterCountLabel(text)}
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11.5px]">
          <button
            type="button"
            onClick={onSample}
            className="inline-flex h-9 items-center rounded-full px-2.5 text-muted transition-colors hover:bg-sunken hover:text-ink"
          >
            {t('Sample', '示例')}
          </button>
          <button
            type="button"
            onClick={onClear}
            disabled={text.length === 0}
            className="inline-flex h-9 items-center rounded-full px-2.5 text-muted transition-colors hover:bg-sunken hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            {t('Clear', '清空')}
          </button>
        </div>
      </div>

      <div className="px-4 py-4 sm:px-5 sm:py-5">
        <label htmlFor={inputId} className="sr-only">
          {t('Text to convert', '要转换的文本')}
        </label>
        <textarea
          id={inputId}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={hintId}
          placeholder={t('Type or paste text here', '在此输入或粘贴文本')}
          spellCheck={false}
          autoComplete="off"
          className="min-h-[136px] min-[60rem]:min-h-[clamp(14rem,32svh,28rem)] w-full resize-y rounded-xl border border-line bg-sunken/30 p-3.5 text-base leading-relaxed text-ink outline-none transition-colors placeholder:text-faint focus:border-accent/60"
        />
        <p id={hintId} className="mt-2 text-xs leading-relaxed text-muted">
          {t(
            'Only Latin letters change; numbers, punctuation and other scripts stay as they are.',
            '仅拉丁字母会转换，数字、标点与其他文字保持不变。',
          )}
        </p>
      </div>
    </section>
  );
}
